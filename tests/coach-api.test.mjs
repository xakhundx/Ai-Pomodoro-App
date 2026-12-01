import test from 'node:test';
import assert from 'node:assert/strict';
import coachHandler, {
  buildGeminiCoachPayload,
  extractGeminiReplyText,
  sanitizeCoachRequest,
} from '../api/coach.js';
import legacyGeminiHandler from '../api/gemini.js';

function createMockRes() {
  const headers = {};
  let statusCode = 200;
  let jsonBody = undefined;
  let ended = false;
  return {
    headers,
    get statusCode() {
      return statusCode;
    },
    get body() {
      return jsonBody;
    },
    get ended() {
      return ended;
    },
    setHeader(k, v) {
      headers[k.toLowerCase()] = v;
    },
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      jsonBody = data;
      ended = true;
      return this;
    },
    end() {
      ended = true;
      return this;
    },
  };
}

test('api/coach: OPTIONS preflight returns 200 with CORS headers', async () => {
  const res = createMockRes();
  await coachHandler({ method: 'OPTIONS' }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['access-control-allow-origin'], '*');
  assert.equal(res.ended, true);
});

test('api/coach: rejects non-POST methods with 405 and fallback flag', async () => {
  const res = createMockRes();
  await coachHandler({ method: 'GET' }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.body.fallback, true);
});

test('api/coach: returns 503 fallback when GEMINI_API_KEY is unset', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const res = createMockRes();
    await coachHandler({ method: 'POST', body: { prompt: 'Hello' } }, res);
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.fallback, true);
  } finally {
    if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
  }
});

test('api/coach: returns 400 fallback when prompt is missing or empty', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'test-secret-key';
  try {
    const res = createMockRes();
    await coachHandler({ method: 'POST', body: { prompt: '   ' } }, res);
    assert.equal(res.statusCode, 400);
    assert.equal(res.body.fallback, true);
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('sanitizeCoachRequest: clamps oversized inputs and drops malformed items', () => {
  const longPrompt = 'a'.repeat(1500);
  const manyTasks = Array.from({ length: 45 }, (_, i) => ({
    id: `t-${i}`,
    text: `Task ${i}`,
    completed: i % 2 === 0,
    priority: i === 0 ? 'high' : i === 1 ? 'invalid_priority' : 'low',
    pomodorosCompleted: i === 0 ? 3.9 : -5,
    subtasks: [
      { text: 'Step 1', completed: true },
      { text: '   ', completed: false },
    ],
  }));

  const res = sanitizeCoachRequest({
    prompt: longPrompt,
    powerLevel: -100,
    timerState: { mode: 'Work', timeLeft: Number.NaN },
    tasks: manyTasks,
    activeTaskId: 't-0',
    history: Array.from({ length: 12 }, (_, i) => ({
      sender: i % 2 === 0 ? 'ai' : 'user',
      text: `Turn ${i}`,
    })),
  });

  assert.equal(res.error, undefined);
  assert.equal(res.data.prompt.length, 1000);
  assert.equal(res.data.powerLevel, 0);
  assert.equal(res.data.timerState.timeLeft, 1500);
  assert.equal(res.data.tasks.length, 30);
  assert.equal(res.data.tasks[0].priority, 'high');
  assert.equal(res.data.tasks[0].pomodorosCompleted, 3);
  assert.equal(res.data.tasks[0].subtasks.length, 1);
  assert.equal(res.data.tasks[1].priority, undefined);
  assert.equal(res.data.tasks[1].pomodorosCompleted, 0);
  assert.equal(res.data.history.length, 8);
});

test('buildGeminiCoachPayload: encodes pinned task, priority, subtasks, and valid alternating history', () => {
  const parsed = sanitizeCoachRequest({
    prompt: 'How should I tackle this?',
    userNickname: 'Ammar',
    powerLevel: 4000,
    timerState: { mode: 'Work', timeLeft: 1250 },
    activeTaskId: 't-1',
    persona: {
      id: 'Hero',
      characterName: 'Isagi Yoichi',
      systemPrompt: 'Speak like Isagi from Blue Lock.',
      world: 'Blue Lock',
      signatureMove: 'Meta-Vision',
    },
    tasks: [
      {
        id: 't-1',
        text: 'Finish React refactor',
        completed: false,
        priority: 'high',
        pomodorosCompleted: 2,
        subtasks: [
          { text: 'Split timer', completed: true },
          { text: 'Write tests', completed: false },
        ],
      },
    ],
    history: [
      { sender: 'ai', text: 'Initial greeting (should be skipped at start of contents)' },
      { sender: 'user', text: 'Hey Isagi!' },
      { sender: 'ai', text: 'Meta-Vision online!' },
      { sender: 'user', text: 'How should I tackle this?' },
    ],
  });

  const payload = buildGeminiCoachPayload(parsed.data);
  const sysText = payload.systemInstruction.parts[0].text;
  assert.match(sysText, /Isagi Yoichi/);
  assert.match(sysText, /Currently Pinned Active Focus Task: "Finish React refactor"/);
  assert.match(sysText, /\[HIGH\]/);
  assert.match(sysText, /★PINNED/);
  assert.match(sysText, /\(1\/2 steps\)/);
  assert.match(sysText, /\(2 pomos\)/);

  // Contents must start with user, alternate user -> model -> user
  assert.equal(payload.contents.length, 3);
  assert.deepEqual(
    payload.contents.map(c => c.role),
    ['user', 'model', 'user']
  );
  assert.equal(payload.contents[2].parts[0].text, 'How should I tackle this?');
});

test('api/coach: calls Gemini 2.5 Flash via x-goog-api-key header (never query string) and returns reply', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'super-secret-server-only-key';

  let capturedUrl = '';
  let capturedHeaders = {};
  globalThis.fetch = async (url, init) => {
    capturedUrl = String(url);
    capturedHeaders = init.headers;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          candidates: [
            {
              content: {
                parts: [{ text: 'Meta-Vision locked! Let us devour your top task right now!' }],
              },
            },
          ],
        };
      },
    };
  };

  try {
    const res = createMockRes();
    await coachHandler(
      {
        method: 'POST',
        body: {
          prompt: 'Motivate me!',
          userNickname: 'Ammar',
          persona: { characterName: 'Isagi Yoichi', systemPrompt: 'Blue Lock coach' },
          tasks: [],
          timerState: { mode: 'Work', timeLeft: 1500 },
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.source, 'gemini-2.5-flash');
    assert.equal(res.body.reply, 'Meta-Vision locked! Let us devour your top task right now!');
    assert.equal(capturedHeaders['x-goog-api-key'], 'super-secret-server-only-key');
    assert.ok(
      !capturedUrl.includes('super-secret-server-only-key'),
      'API key must NEVER appear in the request URL'
    );
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('api/coach: handles upstream failure cleanly with fallback=true and no key leak', async () => {
  const prevKey = process.env.GEMINI_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'super-secret-server-only-key';

  globalThis.fetch = async () => ({
    ok: false,
    status: 500,
    async json() {
      return { error: { message: 'Temporary quota spike' } };
    },
  });

  try {
    const res = createMockRes();
    await coachHandler(
      {
        method: 'POST',
        body: { prompt: 'Plan my tasks' },
      },
      res
    );
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.fallback, true);
    assert.ok(!JSON.stringify(res.body).includes('super-secret-server-only-key'));
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});

test('api/gemini: deprecated open proxy returns 410 pointing to /api/coach', () => {
  const res = createMockRes();
  legacyGeminiHandler({ method: 'POST', body: { contents: [] } }, res);
  assert.equal(res.statusCode, 410);
  assert.equal(res.body.fallback, true);
});

test('api/coach: disables Gemini 2.5 Flash thinking budget, strips thought parts, parses string JSON body, and preserves prior user history', async () => {
  const stringParsed = sanitizeCoachRequest(JSON.stringify({ prompt: 'Second question', history: [{ sender: 'user', text: 'First context' }] }));
  assert.equal(stringParsed.error, undefined);
  assert.equal(stringParsed.data.prompt, 'Second question');

  const payload = buildGeminiCoachPayload(stringParsed.data, 'gemini-2.5-flash');
  assert.deepEqual(payload.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  assert.ok(payload.generationConfig.maxOutputTokens >= 400);
  // Prior user turn must NOT be overwritten when prompt differs
  assert.equal(payload.contents.length, 1);
  assert.equal(payload.contents[0].parts[0].text, 'First context\nSecond question');

  // Thought summary parts must never leak into the visible coach reply
  const extracted = extractGeminiReplyText({
    candidates: [
      {
        content: {
          parts: [
            { thought: true, text: 'Internal chain of thought that should stay hidden.' },
            { text: 'Lock in and finish your top task!' },
          ],
        },
      },
    ],
  });
  assert.equal(extracted, 'Lock in and finish your top task!');

  // Thought-only response must be treated as empty reply (502 fallback)
  const prevKey = process.env.GEMINI_API_KEY;
  const prevFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'secret-test-key';
  globalThis.fetch = async () => ({
    ok: true,
    status: 200,
    async json() {
      return {
        candidates: [{ content: { parts: [{ thought: true, text: 'Only internal thoughts' }] } }],
      };
    },
  });
  try {
    const res = createMockRes();
    await coachHandler({ method: 'POST', body: JSON.stringify({ prompt: 'Hi' }) }, res);
    assert.equal(res.statusCode, 502);
    assert.equal(res.body.fallback, true);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});
