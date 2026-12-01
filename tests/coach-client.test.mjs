import test from 'node:test';
import assert from 'node:assert/strict';
import {
  askGemini,
  resetCoachEndpointCache,
  resolveCoachApiUrl,
} from '../src/services/gemini.ts';
import {
  decodePortableSyncCode,
  encodePortableSyncCode,
} from '../src/services/cloudSync.ts';

const SAMPLE_PERSONA = {
  id: 'Hero',
  label: 'Isagi Yoichi',
  characterName: 'Isagi Yoichi',
  systemPrompt: 'Coach like Isagi Yoichi from Blue Lock.',
  greeting: name => `Meta-Vision active, ${name}!`,
  workFocusQuotes: ['Stay locked in and devour the pitch!'],
  breakQuotes: ['Quick tactical reset.'],
  taskCompleteQuotes: ['GOAL! Direct Shot landed!'],
  over9000Quote: name => `OVER 9,000, ${name}!`,
};

test('resolveCoachApiUrl: skips /api/coach on static GitHub Pages, enables on Vercel/custom hosts, and normalizes bare origins', () => {
  assert.equal(resolveCoachApiUrl('xakhundx.github.io'), null);
  assert.equal(resolveCoachApiUrl('focus-arena.vercel.app'), '/api/coach');
  assert.equal(resolveCoachApiUrl('localhost'), '/api/coach');

  const prevLS = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  try {
    store.set('pomodoro-coach-api-url', 'https://my-focus.vercel.app/');
    assert.equal(resolveCoachApiUrl('xakhundx.github.io'), 'https://my-focus.vercel.app/api/coach');

    store.set('pomodoro-coach-api-url', 'https://my-focus.vercel.app/api/coach');
    assert.equal(resolveCoachApiUrl('xakhundx.github.io'), 'https://my-focus.vercel.app/api/coach');

    // Reject unsafe schemes cleanly and fall back to host rules
    store.set('pomodoro-coach-api-url', 'javascript:alert(1)');
    assert.equal(resolveCoachApiUrl('xakhundx.github.io'), null);
  } finally {
    if (prevLS === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLS;
  }
});

test('askGemini: uses live /api/coach reply when available on Vercel', async () => {
  resetCoachEndpointCache();
  const prevFetch = globalThis.fetch;
  let fetchCount = 0;

  globalThis.fetch = async (url, init) => {
    fetchCount += 1;
    assert.equal(url, '/api/coach');
    const body = JSON.parse(init.body);
    assert.equal(body.activeTaskId, 't-pin');
    assert.equal(body.persona.characterName, 'Isagi Yoichi');
    return {
      ok: true,
      status: 200,
      async json() {
        return { reply: 'Live Gemini 2.5 Flash Isagi reply!', source: 'gemini-2.5-flash' };
      },
    };
  };

  try {
    const reply = await askGemini(
      'Plan my tasks',
      [{ id: 't-pin', text: 'Ship v2', completed: false, priority: 'high' }],
      { mode: 'Work', timeLeft: 1500 },
      SAMPLE_PERSONA,
      'Ammar',
      2000,
      [],
      't-pin'
    );
    assert.equal(reply, 'Live Gemini 2.5 Flash Isagi reply!');
    assert.equal(fetchCount, 1);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('askGemini: seamlessly falls back to local persona engine on 503 and caches unavailability', async () => {
  resetCoachEndpointCache();
  const prevFetch = globalThis.fetch;
  let fetchCount = 0;

  globalThis.fetch = async () => {
    fetchCount += 1;
    return {
      ok: false,
      status: 503,
      async json() {
        return { error: 'Not configured', fallback: true };
      },
    };
  };

  const tasks = [
    { id: 't-1', text: 'Low task', completed: false, priority: 'low' },
    { id: 't-2', text: 'Pinned calculus exam prep', completed: false, priority: 'high', pomodorosCompleted: 1 },
  ];

  try {
    const firstReply = await askGemini(
      'How should I start and organize my tasks?',
      tasks,
      { mode: 'Work', timeLeft: 1500 },
      SAMPLE_PERSONA,
      'Ammar',
      3000,
      [],
      't-2'
    );
    assert.equal(fetchCount, 1);
    assert.match(firstReply, /Pinned calculus exam prep/);
    assert.match(firstReply, /pinned focus task/i);

    // Second turn must NOT re-fetch the 503 endpoint and should break down the pinned task
    const secondReply = await askGemini(
      'Break down my top task step by step',
      tasks,
      { mode: 'Work', timeLeft: 1500 },
      SAMPLE_PERSONA,
      'Ammar',
      3000,
      [],
      't-2'
    );
    assert.equal(fetchCount, 1);
    assert.match(secondReply, /Pinned calculus exam prep/);
  } finally {
    globalThis.fetch = prevFetch;
    resetCoachEndpointCache();
  }
});

test('cloudSync portable transfer preserves priority, subtasks, pomodorosCompleted, and activeTaskId', () => {
  const snapshot = {
    username: 'Ammar',
    activeTaskId: 't-1',
    tasks: [
      {
        id: 't-1',
        text: 'Prepare presentation',
        completed: false,
        priority: 'high',
        pomodorosCompleted: 3,
        subtasks: [
          { id: 's-1', text: 'Outline slides', completed: true },
          { id: 's-2', text: 'Practice talk', completed: false },
        ],
      },
    ],
    powerLevel: 5000,
    focusHistory: [{ date: '2026-12-01', minutes: 50, sessions: 2, tasksCompleted: 3 }],
    unlockedAchievementIds: ['dbz-1'],
    claimedBonusThemeId: 'bluelock',
    activeThemeId: 'bluelock',
    workDuration: 25,
    breakDuration: 5,
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  const code = encodePortableSyncCode(snapshot);
  const decoded = decodePortableSyncCode(`https://xakhundx.github.io/Ai-Pomodoro-App/?sync=${code}`);
  assert.deepEqual(decoded, snapshot);
});
