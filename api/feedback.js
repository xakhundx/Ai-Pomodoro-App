/**
 * Vercel Serverless Function: Cross-Device Feedback & Admin Inbox API (`/api/feedback`)
 *
 * - POST  /api/feedback : Validates & stores Guest/User feedback in Supabase `focus_feedback`
 *                         AND optionally forwards an email via Resend (`RESEND_API_KEY`) or a webhook.
 * - GET   /api/feedback : Lists recent feedback entries for the Owner Admin Inbox.
 * - PATCH /api/feedback : Marks feedback IDs as read in Supabase `focus_feedback`.
 *
 * Optional Server Environment Variables:
 * - SUPABASE_URL
 * - SUPABASE_SERVICE_ROLE_KEY (preferred) or SUPABASE_ANON_KEY
 * - RESEND_API_KEY            (optional — instant transactional email delivery via Resend)
 * - RESEND_FROM_EMAIL         (optional — defaults to "Focus Arena <onboarding@resend.dev>")
 * - OWNER_EMAIL               (optional — defaults to "ammar.akhund2017@gmail.com")
 * - FEEDBACK_WEBHOOK_URL      (optional — Slack / Discord / Google Apps Script webhook)
 * - ADMIN_INBOX_SECRET        (optional — if set, GET & PATCH require matching `x-admin-secret` header)
 */
import crypto from 'node:crypto';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const DEFAULT_OWNER_EMAIL = 'ammar.akhund2017@gmail.com';
const REQUEST_TIMEOUT_MS = 9000;

function clampString(val, maxLen) {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parseJsonBody(raw) {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw && typeof raw === 'object' ? raw : {};
}

export function sanitizeFeedbackPayload(body) {
  const safe = parseJsonBody(body);
  const message = clampString(safe.message, 2500);
  const featureRequest = clampString(safe.featureRequest, 400);

  if (!message && !featureRequest) {
    return { error: 'Feedback message is required.' };
  }

  const type = safe.type === 'survey' ? 'survey' : 'feedback';
  const rawId = clampString(safe.id, 80);
  const id = /^[a-zA-Z0-9_-]{3,80}$/.test(rawId)
    ? rawId
    : `fb_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const nickname = clampString(safe.nickname, 60) || 'Guest';
  const rawEmail = clampString(safe.contactEmail, 160);
  const validEmail = EMAIL_RE.test(rawEmail) ? rawEmail : '';
  const isGuest = safe.isGuest !== undefined ? Boolean(safe.isGuest) : !validEmail;

  const rawRating = Number(safe.rating);
  const rating =
    Number.isFinite(rawRating) && rawRating >= 1 && rawRating <= 5
      ? Math.round(rawRating)
      : 5;

  const favoriteTheme = clampString(safe.favoriteTheme, 100);
  const activeTheme = clampString(safe.activeTheme, 100) || 'Dragon Ball';
  const sourceHost = clampString(safe.sourceHost, 120);
  const rawIso = clampString(safe.createdAtIso, 40);
  const createdAtIso =
    rawIso && !Number.isNaN(Date.parse(rawIso)) ? rawIso : new Date().toISOString();

  return {
    data: {
      id,
      type,
      nickname,
      contactEmail: validEmail || 'Guest (No Email)',
      validEmail: validEmail || null,
      isGuest,
      rating,
      favoriteTheme,
      featureRequest,
      message: message || `Requested Theme/Feature: ${featureRequest}`,
      activeTheme,
      sourceHost,
      createdAtIso,
    },
  };
}

function getSupabaseServerConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '')
    .trim()
    .replace(/\/$/, '');
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();
  return { url, key };
}

function verifyAdminSecret(req) {
  const expected = (process.env.ADMIN_INBOX_SECRET || '').trim();
  if (!expected) return true;
  const provided = clampString(
    req.headers?.['x-admin-secret'] || req.headers?.['X-Admin-Secret'] || '',
    200
  );
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function fetchTimed(url, init) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function storeInSupabase(entry) {
  const { url, key } = getSupabaseServerConfig();
  if (!url || !key) return false;
  try {
    const res = await fetchTimed(`${url}/rest/v1/focus_feedback`, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: entry.id,
        type: entry.type,
        nickname: entry.nickname,
        contact_email: entry.contactEmail,
        is_guest: entry.isGuest,
        rating: entry.rating,
        favorite_theme: entry.favoriteTheme || null,
        feature_request: entry.featureRequest || null,
        message: entry.message,
        active_theme: entry.activeTheme,
        source_host: entry.sourceHost || null,
        read: false,
        created_at: entry.createdAtIso,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendViaResend(entry) {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return false;
  const ownerEmail = (process.env.OWNER_EMAIL || DEFAULT_OWNER_EMAIL).trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || 'Focus Arena <onboarding@resend.dev>').trim();

  const subject =
    entry.type === 'survey'
      ? `📋 Focus Arena Survey (${entry.rating}/5⭐) from ${entry.nickname}`
      : `⭐ Focus Arena ${entry.rating}/5 Feedback from ${entry.nickname}`;

  const lines = [
    `Type: ${entry.type === 'survey' ? 'Full Feedback Survey' : 'Instant In-App Feedback'}`,
    `Sender: ${entry.nickname} (${entry.isGuest ? 'Guest' : 'Signed-In User'})`,
    `Contact: ${entry.contactEmail}`,
    `Rating: ${entry.rating} / 5`,
    `Active Theme: ${entry.activeTheme}`,
  ];
  if (entry.favoriteTheme) lines.push(`Favorite Theme: ${entry.favoriteTheme}`);
  if (entry.featureRequest) lines.push(`Requested Theme/Feature: ${entry.featureRequest}`);
  if (entry.sourceHost) lines.push(`Source: ${entry.sourceHost}`);
  lines.push(`Submitted At: ${entry.createdAtIso}`, '', 'Message:', entry.message);

  const payload = {
    from: fromEmail,
    to: [ownerEmail],
    subject,
    text: lines.join('\n'),
  };
  if (entry.validEmail) {
    payload.reply_to = entry.validEmail;
  }

  try {
    const res = await fetchTimed('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendViaServerWebhook(entry) {
  const webhookUrl = (
    process.env.FEEDBACK_WEBHOOK_URL ||
    process.env.USER_TRACKING_WEBHOOK_URL ||
    ''
  ).trim();
  if (!webhookUrl) return false;
  try {
    const res = await fetchTimed(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,x-admin-secret');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method === 'POST') {
    const parsed = sanitizeFeedbackPayload(req.body);
    if (parsed.error) {
      return res.status(400).json({ ok: false, error: parsed.error });
    }

    const entry = parsed.data;
    const [storedInCloud, emailed, webhookSent] = await Promise.all([
      storeInSupabase(entry),
      sendViaResend(entry),
      sendViaServerWebhook(entry),
    ]);

    const ok = storedInCloud || emailed || webhookSent;
    return res.status(ok ? 200 : 503).json({
      ok,
      id: entry.id,
      storedInCloud,
      emailed,
      webhookSent,
      error: ok
        ? undefined
        : 'No server feedback destination (Supabase, Resend, or Webhook) is configured.',
    });
  }

  if (req.method === 'GET') {
    if (!verifyAdminSecret(req)) {
      return res.status(401).json({ error: 'Unauthorized admin inbox request.' });
    }
    const { url, key } = getSupabaseServerConfig();
    if (!url || !key) {
      return res.status(503).json({ error: 'Supabase is not configured on the server.', items: [] });
    }
    const rawLimit = Number(req.query?.limit ?? 100);
    const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(200, Math.floor(rawLimit))) : 100;

    try {
      const supaRes = await fetchTimed(
        `${url}/rest/v1/focus_feedback?select=id,type,nickname,contact_email,is_guest,rating,favorite_theme,feature_request,message,active_theme,source_host,read,created_at&order=created_at.desc&limit=${limit}`,
        {
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
          },
        }
      );
      if (!supaRes.ok) {
        return res.status(502).json({ error: 'Failed to read feedback inbox.', items: [] });
      }
      const rows = await supaRes.json();
      const items = (Array.isArray(rows) ? rows : []).map(r => {
        const iso = typeof r.created_at === 'string' ? r.created_at : new Date().toISOString();
        const dt = new Date(iso);
        return {
          id: String(r.id),
          type: r.type === 'survey' || r.type === 'new_user' ? r.type : 'feedback',
          nickname: String(r.nickname || 'Guest'),
          gmail: String(r.contact_email || 'Guest (No Email)'),
          isGuest: Boolean(r.is_guest),
          rating: typeof r.rating === 'number' ? r.rating : undefined,
          favoriteTheme: r.favorite_theme ? String(r.favorite_theme) : undefined,
          featureRequest: r.feature_request ? String(r.feature_request) : undefined,
          activeTheme: r.active_theme ? String(r.active_theme) : undefined,
          sourceHost: r.source_host ? String(r.source_host) : undefined,
          message: String(r.message || ''),
          createdAt: Number.isNaN(dt.getTime()) ? iso : dt.toLocaleString(),
          createdAtIso: iso,
          read: Boolean(r.read),
          syncedFromCloud: true,
          deliveryStatus: 'delivered',
        };
      });
      return res.status(200).json({ items });
    } catch {
      return res.status(502).json({ error: 'Unable to reach Supabase feedback table.', items: [] });
    }
  }

  if (req.method === 'PATCH') {
    if (!verifyAdminSecret(req)) {
      return res.status(401).json({ error: 'Unauthorized admin inbox request.' });
    }
    const { url, key } = getSupabaseServerConfig();
    if (!url || !key) {
      return res.status(503).json({ error: 'Supabase is not configured on the server.' });
    }
    const body = parseJsonBody(req.body);
    const ids = Array.isArray(body.ids)
      ? body.ids
          .map(id => clampString(String(id), 80))
          .filter(id => /^[a-zA-Z0-9_-]{3,80}$/.test(id))
          .slice(0, 100)
      : [];

    if (ids.length === 0) {
      return res.status(400).json({ error: 'No valid feedback IDs provided.' });
    }

    try {
      const filter = `(${ids.join(',')})`;
      const supaRes = await fetchTimed(
        `${url}/rest/v1/focus_feedback?id=in.${encodeURIComponent(filter)}`,
        {
          method: 'PATCH',
          headers: {
            apikey: key,
            Authorization: `Bearer ${key}`,
            'Content-Type': 'application/json',
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ read: true }),
        }
      );
      return res.status(supaRes.ok ? 200 : 502).json({ ok: supaRes.ok });
    } catch {
      return res.status(502).json({ ok: false });
    }
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
