/**
 * Vercel Serverless Function: Real Gemini 2.5 Flash AI Persona Coach Endpoint
 * Keeps GEMINI_API_KEY strictly on the server — NEVER exposed to frontend bundles.
 *
 * Required Vercel Environment Variable:
 * - GEMINI_API_KEY (from Google AI Studio: https://aistudio.google.com/apikey)
 *
 * Optional:
 * - GEMINI_MODEL (defaults to "gemini-2.5-flash")
 */

const MAX_PROMPT_LENGTH = 1000;
const MAX_TASKS = 30;
const MAX_HISTORY_TURNS = 8;
const REQUEST_TIMEOUT_MS = 12000;

function clampString(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export function sanitizeCoachRequest(body) {
  let parsedBody = body;
  if (typeof parsedBody === 'string') {
    try {
      parsedBody = JSON.parse(parsedBody);
    } catch {
      parsedBody = {};
    }
  }
  const safeBody = parsedBody && typeof parsedBody === 'object' ? parsedBody : {};
  const prompt = clampString(safeBody.prompt, MAX_PROMPT_LENGTH);
  if (!prompt) {
    return { error: 'Prompt is required.' };
  }

  const personaRaw = safeBody.persona && typeof safeBody.persona === 'object' ? safeBody.persona : {};
  const persona = {
    id: clampString(personaRaw.id, 40) || 'Mentor',
    characterName: clampString(personaRaw.characterName, 80) || 'Focus Coach',
    systemPrompt: clampString(personaRaw.systemPrompt, 800) || 'You are a supportive productivity coach.',
    world: clampString(personaRaw.world, 100),
    signatureMove: clampString(personaRaw.signatureMove, 140),
  };

  const userNickname = clampString(safeBody.userNickname, 60) || 'Warrior';
  const powerLevel =
    typeof safeBody.powerLevel === 'number' && Number.isFinite(safeBody.powerLevel)
      ? Math.max(0, Math.floor(safeBody.powerLevel))
      : 0;

  const timerRaw = safeBody.timerState && typeof safeBody.timerState === 'object' ? safeBody.timerState : {};
  const mode = timerRaw.mode === 'Break' ? 'Break' : 'Work';
  const timeLeft =
    typeof timerRaw.timeLeft === 'number' && Number.isFinite(timerRaw.timeLeft)
      ? Math.max(0, Math.floor(timerRaw.timeLeft))
      : 1500;

  const activeTaskId = clampString(safeBody.activeTaskId, 80) || null;

  const tasks = Array.isArray(safeBody.tasks)
    ? safeBody.tasks.slice(0, MAX_TASKS).map(t => {
        const subtasks = Array.isArray(t?.subtasks)
          ? t.subtasks.slice(0, 15).map(st => ({
              text: clampString(st?.text, 120),
              completed: Boolean(st?.completed),
            }))
          : [];
        const priority =
          t?.priority === 'high' || t?.priority === 'medium' || t?.priority === 'low'
            ? t.priority
            : undefined;
        const pomodorosCompleted =
          typeof t?.pomodorosCompleted === 'number' && Number.isFinite(t.pomodorosCompleted)
            ? Math.max(0, Math.floor(t.pomodorosCompleted))
            : 0;
        return {
          id: clampString(t?.id, 80),
          text: clampString(t?.text, 220),
          completed: Boolean(t?.completed),
          priority,
          subtasks: subtasks.filter(st => st.text.length > 0),
          pomodorosCompleted,
        };
      }).filter(t => t.text.length > 0)
    : [];

  const history = Array.isArray(safeBody.history)
    ? safeBody.history
        .slice(-MAX_HISTORY_TURNS)
        .map(turn => ({
          sender: turn?.sender === 'user' ? 'user' : 'ai',
          text: clampString(turn?.text, 500),
        }))
        .filter(turn => turn.text.length > 0)
    : [];

  return {
    data: {
      prompt,
      persona,
      userNickname,
      powerLevel,
      timerState: { mode, timeLeft },
      tasks,
      activeTaskId,
      history,
    },
  };
}

export function buildGeminiCoachPayload(data, model = 'gemini-2.5-flash') {
  const { prompt, persona, userNickname, powerLevel, timerState, tasks, activeTaskId, history } = data;

  const mins = Math.floor(timerState.timeLeft / 60);
  const secs = String(timerState.timeLeft % 60).padStart(2, '0');

  const activeTask = activeTaskId ? tasks.find(t => t.id === activeTaskId && !t.completed) : null;

  const taskSummary =
    tasks.length > 0
      ? tasks
          .map(t => {
            const box = t.completed ? '[x]' : '[ ]';
            const pri = t.priority ? ` [${t.priority.toUpperCase()}]` : '';
            const pin = activeTask && activeTask.id === t.id ? ' ★PINNED' : '';
            const pomos = t.pomodorosCompleted > 0 ? ` (${t.pomodorosCompleted} pomos)` : '';
            const sub =
              t.subtasks.length > 0
                ? ` (${t.subtasks.filter(s => s.completed).length}/${t.subtasks.length} steps)`
                : '';
            return `${box}${pri}${pin} ${t.text}${sub}${pomos}`;
          })
          .join(' | ')
      : 'No tasks added yet.';

  const worldInfo = persona.world
    ? ` from ${persona.world}${persona.signatureMove ? ` (signature: ${persona.signatureMove})` : ''}`
    : '';

  const systemText = `${persona.systemPrompt}
You are ${persona.characterName}${worldInfo}, coaching "${userNickname}" inside Focus Arena (an AI Pomodoro workspace created by Ammar Akhund).
Current User Power Level: ${powerLevel} (+1,000 per completed task or Pomodoro; major milestone at 9,000).
Current Timer State: ${timerState.mode} mode, ${mins}:${secs} remaining.${
    activeTask ? `\nCurrently Pinned Active Focus Task: "${activeTask.text}" (${activeTask.pomodorosCompleted} Pomodoros completed on it).` : ''
  }
Current User Tasks: ${taskSummary}

RULES:
- Stay deeply, authentically in character with accurate lore from your universe.
- If the user chats casually, vents, or asks lore/fun questions, respond naturally in character without forcing task talk.
- If asked to plan, organize, prioritize, study, or break down a task, give concrete, practical steps referencing their actual tasks (prioritizing their pinned active task or HIGH priority items first).
- Keep replies crisp (2-4 sentences max), warm, engaging, and completely free of technical or developer jargon.`;

  // Build alternating multi-turn contents cleanly for Gemini generateContent
  const contents = [];
  for (const turn of history) {
    const role = turn.sender === 'user' ? 'user' : 'model';
    if (contents.length === 0 && role === 'model') {
      // Gemini expects contents to begin with a user turn when supplying history
      continue;
    }
    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts[0].text += `\n${turn.text}`;
    } else {
      contents.push({ role, parts: [{ text: turn.text }] });
    }
  }

  // Ensure the latest user prompt is present as the final user turn without overwriting prior user context
  const lastTurn = contents[contents.length - 1];
  if (!lastTurn || lastTurn.role !== 'user') {
    contents.push({ role: 'user', parts: [{ text: prompt }] });
  } else {
    const currentText = lastTurn.parts[0].text;
    if (currentText !== prompt && !currentText.endsWith(`\n${prompt}`)) {
      lastTurn.parts[0].text = `${currentText}\n${prompt}`;
    }
  }

  const generationConfig = {
    temperature: 0.85,
    topP: 0.92,
    maxOutputTokens: 420,
  };

  // Disable thinking budget on Gemini 2.5 Flash so reasoning tokens never starve short coach replies
  if (/^gemini-2\.5-flash/i.test(model)) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  return {
    systemInstruction: {
      parts: [{ text: systemText }],
    },
    contents,
    generationConfig,
  };
}

export function extractGeminiReplyText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .filter(p => !p?.thought && typeof p?.text === 'string')
    .map(p => p.text)
    .join('')
    .trim();
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed', fallback: true });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'GEMINI_API_KEY is not configured on the server.',
      fallback: true,
    });
  }

  const parsed = sanitizeCoachRequest(req.body);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error, fallback: true });
  }

  const sanitizedModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').replace(
    /[^a-zA-Z0-9._-]/g,
    ''
  );
  const model = sanitizedModel || 'gemini-2.5-flash';
  const payload = buildGeminiCoachPayload(parsed.data, model);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      }
    );

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      const safeStatus = response.status === 429 ? 429 : 502;
      return res.status(safeStatus).json({
        error: 'Upstream AI service error.',
        fallback: true,
      });
    }

    const reply = extractGeminiReplyText(data);

    if (!reply) {
      return res.status(502).json({
        error: 'Empty reply from AI service.',
        fallback: true,
      });
    }

    return res.status(200).json({ reply, source: model });
  } catch (error) {
    const isAbort = error?.name === 'AbortError';
    console.error('Coach API Error:', isAbort ? 'Request timed out' : error?.message || error);
    return res.status(isAbort ? 504 : 502).json({
      error: isAbort ? 'AI Coach timed out.' : 'Unable to reach AI Coach service.',
      fallback: true,
    });
  } finally {
    clearTimeout(timeout);
  }
}
