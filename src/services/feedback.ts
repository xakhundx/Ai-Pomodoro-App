import { APP_CONFIG } from '../config/appConfig';
import type { AdminNotification } from '../types/app';
import {
  fetchCloudFeedback,
  isCloudSyncConfigured,
  markCloudFeedbackRead,
  submitCloudFeedback,
} from './cloudSync';
import { resolveBackendOrigin } from './payments';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PLACEHOLDER_EMAILS = new Set([
  'anonymous@gmail.com',
  'guest@example.com',
  'no-email@example.com',
  'none@none.com',
]);

export interface FeedbackSubmissionInput {
  id: string;
  type: 'feedback' | 'survey';
  nickname: string;
  contactEmail?: string;
  isGuest: boolean;
  rating: number;
  message: string;
  favoriteTheme?: string;
  featureRequest?: string;
  activeTheme: string;
  createdAtIso: string;
  sourceHost?: string;
  webhookUrl?: string;
}

export interface EmailRelayResult {
  ok: boolean;
  provider: 'web3forms' | 'formsubmit' | null;
  needsActivation: boolean;
  message?: string;
}

export interface FeedbackDeliveryResult {
  delivered: boolean;
  channels: {
    apiRelay: boolean;
    cloudInbox: boolean;
    emailRelay: boolean;
    webhook: boolean;
  };
  needsEmailActivation: boolean;
  emailProvider: 'web3forms' | 'formsubmit' | 'api' | null;
  detailMessage?: string;
}

export interface RemoteInboxSyncResult {
  source: 'api' | 'supabase' | 'none';
  items: AdminNotification[];
  error?: string;
}

/**
 * Returns a clean valid email address or null (rejects Guest placeholders like anonymous@gmail.com).
 */
export function extractValidEmail(raw?: string | null): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 160) return null;
  const lower = trimmed.toLowerCase();
  if (PLACEHOLDER_EMAILS.has(lower)) return null;
  return EMAIL_RE.test(trimmed) ? trimmed : null;
}

function getStorageSafe(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function getWeb3FormsAccessKey(): string {
  const storage = getStorageSafe();
  return (
    ((import.meta as any).env?.VITE_WEB3FORMS_ACCESS_KEY as string) ||
    storage?.getItem('pomodoro-web3forms-key') ||
    APP_CONFIG.WEB3FORMS_ACCESS_KEY ||
    ''
  ).trim();
}

export function getFormSubmitTarget(): string {
  const storage = getStorageSafe();
  return (
    ((import.meta as any).env?.VITE_FORMSUBMIT_ENDPOINT as string) ||
    storage?.getItem('pomodoro-formsubmit-endpoint') ||
    APP_CONFIG.FORMSUBMIT_ENDPOINT ||
    APP_CONFIG.OWNER_EMAIL
  ).trim();
}

export function getEffectiveWebhookUrl(override?: string): string {
  const storage = getStorageSafe();
  return (
    override ||
    ((import.meta as any).env?.VITE_WEBHOOK_URL as string) ||
    storage?.getItem('pomodoro-webhook-url') ||
    APP_CONFIG.USER_TRACKING_WEBHOOK_URL ||
    ''
  ).trim();
}

export function isRemoteFeedbackInboxConfigured(hostnameOverride?: string): boolean {
  return isCloudSyncConfigured() || resolveBackendOrigin(hostnameOverride) !== null;
}

export function buildFeedbackSubject(input: FeedbackSubmissionInput): string {
  const safeName = (input.nickname || 'Guest').trim().slice(0, 60);
  const roleTag = input.isGuest ? 'Guest' : 'User';
  if (input.type === 'survey') {
    return `📋 Focus Arena Survey (${input.rating}/5⭐) from ${safeName} (${roleTag})`;
  }
  return `⭐ Focus Arena ${input.rating}/5 Feedback from ${safeName} (${roleTag})`;
}

/**
 * Builds a clean email payload safe for Guest users (omits `_replyto` unless a genuine email was provided
 * and disables FormSubmit CAPTCHA so AJAX requests are never silently dropped).
 */
export function buildFormSubmitPayload(input: FeedbackSubmissionInput): Record<string, string | number> {
  const validEmail = extractValidEmail(input.contactEmail);
  const safeName = (input.nickname || 'Guest').trim().slice(0, 60);
  const payload: Record<string, string | number> = {
    _subject: buildFeedbackSubject(input),
    _template: 'table',
    _captcha: 'false',
    name: safeName,
    Feedback_Type: input.type === 'survey' ? 'Full Feedback Survey' : 'Instant In-App Feedback',
    Sender_Role: input.isGuest ? 'Guest (No Account)' : 'Signed-In User',
    Sender_Contact: validEmail || 'Guest (No Email Provided)',
    Star_Rating: `${input.rating} / 5 Stars`,
    Active_Theme: input.activeTheme || 'Dragon Ball',
    message: input.message.trim(),
    Submitted_From: input.sourceHost || 'Focus Arena Web',
    Submitted_At: input.createdAtIso,
  };

  if (input.favoriteTheme) {
    payload.Favorite_Theme = input.favoriteTheme;
  }
  if (input.featureRequest) {
    payload.Requested_Theme_Or_Feature = input.featureRequest;
  }
  if (validEmail) {
    payload._replyto = validEmail;
  }

  return payload;
}

/**
 * Builds a clean pre-filled mailto: fallback link so users never lose their feedback
 * even when offline or when browser extensions block third-party email relays.
 */
export function buildOwnerMailtoHref(input: {
  type: 'feedback' | 'survey';
  nickname: string;
  contactEmail?: string;
  isGuest: boolean;
  rating: number;
  message: string;
  favoriteTheme?: string;
  featureRequest?: string;
  activeTheme: string;
}): string {
  const safeName = (input.nickname || 'Guest').trim().slice(0, 60);
  const validEmail = extractValidEmail(input.contactEmail);
  const subject =
    input.type === 'survey'
      ? `Focus Arena Survey (${input.rating}/5) from ${safeName}`
      : `Focus Arena Feedback (${input.rating}/5) from ${safeName}`;

  const lines = [
    `From: ${safeName} (${input.isGuest ? 'Guest' : 'User'})`,
    `Reply Contact: ${validEmail || 'None provided'}`,
    `Rating: ${input.rating} / 5`,
    `Active Theme: ${input.activeTheme}`,
  ];
  if (input.favoriteTheme) lines.push(`Favorite Theme: ${input.favoriteTheme}`);
  if (input.featureRequest) lines.push(`Requested Theme/Feature: ${input.featureRequest}`);
  lines.push('', 'Feedback:', input.message.trim());

  const body = lines.join('\n').slice(0, 1500);
  return `mailto:${APP_CONFIG.OWNER_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends feedback email directly from static sites via Web3Forms (if configured) or FormSubmit.
 * Strictly inspects the upstream JSON response instead of ignoring silent failures or activation prompts.
 */
export async function sendStaticEmailRelay(
  input: FeedbackSubmissionInput
): Promise<EmailRelayResult> {
  const validEmail = extractValidEmail(input.contactEmail);
  const safeName = (input.nickname || 'Guest').trim().slice(0, 60);
  const web3Key = getWeb3FormsAccessKey();

  if (web3Key) {
    try {
      const w3Payload: Record<string, string | number> = {
        access_key: web3Key,
        subject: buildFeedbackSubject(input),
        from_name: `${safeName} (Focus Arena)`,
        Feedback_Type: input.type === 'survey' ? 'Full Feedback Survey' : 'Instant In-App Feedback',
        Sender_Role: input.isGuest ? 'Guest' : 'User',
        Sender_Contact: validEmail || 'Guest (No Email)',
        Star_Rating: `${input.rating} / 5 Stars`,
        Active_Theme: input.activeTheme,
        message: input.message.trim(),
        Submitted_From: input.sourceHost || 'Focus Arena Web',
      };
      if (input.favoriteTheme) w3Payload.Favorite_Theme = input.favoriteTheme;
      if (input.featureRequest) w3Payload.Requested_Theme_Or_Feature = input.featureRequest;
      if (validEmail) w3Payload.replyto = validEmail;

      const res = await fetchWithTimeout('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(w3Payload),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success === true) {
        return { ok: true, provider: 'web3forms', needsActivation: false, message: data?.message };
      }
      return {
        ok: false,
        provider: 'web3forms',
        needsActivation: false,
        message: typeof data?.message === 'string' ? data.message : `HTTP ${res.status}`,
      };
    } catch (err: any) {
      return {
        ok: false,
        provider: 'web3forms',
        needsActivation: false,
        message: err?.name === 'AbortError' ? 'Email relay timed out.' : 'Unable to reach Web3Forms.',
      };
    }
  }

  // Default zero-config relay: FormSubmit AJAX endpoint
  const target = getFormSubmitTarget();
  if (!target) {
    return { ok: false, provider: null, needsActivation: false, message: 'No owner email configured.' };
  }

  try {
    const res = await fetchWithTimeout(
      `https://formsubmit.co/ajax/${encodeURIComponent(target)}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(buildFormSubmitPayload(input)),
      }
    );
    const data = await res.json().catch(() => null);
    const msg = typeof data?.message === 'string' ? data.message : '';
    const isSuccess = res.ok && (data?.success === true || data?.success === 'true');
    const needsActivation = !isSuccess && /activat/i.test(msg);

    const storage = getStorageSafe();
    if (storage) {
      if (needsActivation) {
        storage.setItem('pomodoro-formsubmit-needs-activation', 'true');
      } else if (isSuccess) {
        storage.removeItem('pomodoro-formsubmit-needs-activation');
      }
    }

    return {
      ok: isSuccess,
      provider: 'formsubmit',
      needsActivation,
      message: msg || (isSuccess ? 'Delivered via FormSubmit.' : `HTTP ${res.status}`),
    };
  } catch (err: any) {
    return {
      ok: false,
      provider: 'formsubmit',
      needsActivation: false,
      message: err?.name === 'AbortError' ? 'Email relay timed out.' : 'Unable to reach FormSubmit.',
    };
  }
}

async function sendToBackendFeedbackApi(
  input: FeedbackSubmissionInput,
  hostnameOverride?: string
): Promise<{ reachable: boolean; storedInCloud: boolean; emailed: boolean; webhookSent: boolean }> {
  const origin = resolveBackendOrigin(hostnameOverride);
  if (origin === null) {
    return { reachable: false, storedInCloud: false, emailed: false, webhookSent: false };
  }
  try {
    const res = await fetchWithTimeout(`${origin}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        id: input.id,
        type: input.type,
        nickname: input.nickname,
        contactEmail: extractValidEmail(input.contactEmail) || '',
        isGuest: input.isGuest,
        rating: input.rating,
        favoriteTheme: input.favoriteTheme || '',
        featureRequest: input.featureRequest || '',
        message: input.message.trim(),
        activeTheme: input.activeTheme,
        sourceHost: input.sourceHost || '',
        createdAtIso: input.createdAtIso,
      }),
    });
    if (!res.ok) {
      return { reachable: false, storedInCloud: false, emailed: false, webhookSent: false };
    }
    const data = await res.json().catch(() => null);
    return {
      reachable: Boolean(data?.ok),
      storedInCloud: Boolean(data?.storedInCloud),
      emailed: Boolean(data?.emailed),
      webhookSent: Boolean(data?.webhookSent),
    };
  } catch {
    return { reachable: false, storedInCloud: false, emailed: false, webhookSent: false };
  }
}

async function sendToCustomWebhook(
  input: FeedbackSubmissionInput,
  webhookUrl: string
): Promise<boolean> {
  if (!webhookUrl) return false;
  try {
    const validEmail = extractValidEmail(input.contactEmail);
    await fetchWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          id: input.id,
          event: input.type === 'survey' ? 'survey_submitted' : 'feedback_submitted',
          nickname: input.nickname,
          contactEmail: validEmail || 'Guest (No Email)',
          isGuest: input.isGuest,
          rating: input.rating,
          favoriteTheme: input.favoriteTheme || '',
          featureRequest: input.featureRequest || '',
          message: input.message.trim(),
          activeTheme: input.activeTheme,
          sourceHost: input.sourceHost || '',
          createdAt: input.createdAtIso,
        }),
      },
      8000
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Multi-channel feedback delivery:
 * 1. Vercel `/api/feedback` (if hosted on Vercel or `API_BASE_URL` is configured)
 * 2. Direct Supabase `focus_feedback` table (cross-device Owner Admin Inbox, works on static GitHub Pages!)
 * 3. Direct static email relay (Web3Forms or FormSubmit with strict response checking)
 * 4. Optional custom Google Apps Script / Zapier webhook
 */
export async function deliverFeedbackSubmission(
  input: FeedbackSubmissionInput,
  hostnameOverride?: string
): Promise<FeedbackDeliveryResult> {
  const validEmail = extractValidEmail(input.contactEmail);
  const effectiveWebhook = getEffectiveWebhookUrl(input.webhookUrl);

  // Run Vercel API (if configured) first so we avoid duplicate emails/rows if server handles both
  const apiResult = await sendToBackendFeedbackApi(input, hostnameOverride);

  const cloudPromise = apiResult.storedInCloud
    ? Promise.resolve(true)
    : isCloudSyncConfigured()
      ? submitCloudFeedback({
          id: input.id,
          type: input.type,
          nickname: (input.nickname || 'Guest').trim().slice(0, 60),
          contactEmail: validEmail || 'Guest (No Email)',
          isGuest: input.isGuest,
          rating: input.rating,
          favoriteTheme: input.favoriteTheme,
          featureRequest: input.featureRequest,
          message: input.message.trim(),
          activeTheme: input.activeTheme,
          sourceHost: input.sourceHost,
          createdAtIso: input.createdAtIso,
        })
      : Promise.resolve(false);

  const emailPromise: Promise<EmailRelayResult> = apiResult.emailed
    ? Promise.resolve({ ok: true, provider: null, needsActivation: false, message: 'Emailed via backend API.' })
    : sendStaticEmailRelay(input);

  const webhookPromise =
    apiResult.webhookSent || !effectiveWebhook
      ? Promise.resolve(apiResult.webhookSent)
      : sendToCustomWebhook(input, effectiveWebhook);

  const [cloudInbox, emailRes, webhook] = await Promise.all([
    cloudPromise,
    emailPromise,
    webhookPromise,
  ]);

  const emailDelivered = apiResult.emailed || emailRes.ok;
  const delivered = apiResult.reachable || cloudInbox || emailDelivered || webhook;

  return {
    delivered,
    channels: {
      apiRelay: apiResult.reachable,
      cloudInbox,
      emailRelay: emailDelivered,
      webhook,
    },
    needsEmailActivation: !emailDelivered && emailRes.needsActivation,
    emailProvider: apiResult.emailed ? 'api' : emailRes.provider,
    detailMessage: emailRes.message,
  };
}

/**
 * Merges local Admin Inbox entries with cross-device cloud/server entries,
 * deduplicating by `id`, preserving `read` state across both sources, and sorting newest first.
 */
export function mergeAdminNotifications(
  localItems: AdminNotification[],
  remoteItems: AdminNotification[],
  maxItems = 150
): AdminNotification[] {
  const map = new Map<string, AdminNotification>();

  for (const item of localItems) {
    map.set(item.id, item);
  }

  for (const remote of remoteItems) {
    const existing = map.get(remote.id);
    if (existing) {
      map.set(remote.id, {
        ...existing,
        ...remote,
        read: Boolean(existing.read || remote.read),
        syncedFromCloud: true,
        deliveryStatus: 'delivered',
      });
    } else {
      map.set(remote.id, {
        ...remote,
        syncedFromCloud: true,
        deliveryStatus: 'delivered',
      });
    }
  }

  const getSortTime = (item: AdminNotification): number => {
    if (item.createdAtIso) {
      const ms = Date.parse(item.createdAtIso);
      if (!Number.isNaN(ms)) return ms;
    }
    const ms = Date.parse(item.createdAt);
    return Number.isNaN(ms) ? 0 : ms;
  };

  return Array.from(map.values())
    .sort((a, b) => getSortTime(b) - getSortTime(a))
    .slice(0, maxItems);
}

/**
 * Pulls cross-device feedback for the Owner's Admin Inbox from `/api/feedback` (if configured)
 * or directly from Supabase `focus_feedback`.
 */
export async function syncOwnerInboxFromRemote(
  hostnameOverride?: string,
  adminSecret?: string
): Promise<RemoteInboxSyncResult> {
  const origin = resolveBackendOrigin(hostnameOverride);
  if (origin !== null) {
    try {
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (adminSecret?.trim()) {
        headers['x-admin-secret'] = adminSecret.trim();
      }
      const res = await fetchWithTimeout(`${origin}/api/feedback?limit=100`, { headers }, 8000);
      if (res.status === 401) {
        return {
          source: 'api',
          items: [],
          error: 'Admin Inbox Secret required — enter ADMIN_INBOX_SECRET in the Setup tab.',
        };
      }
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (Array.isArray(data?.items)) {
          return { source: 'api', items: data.items as AdminNotification[] };
        }
      }
    } catch {
      // Fall through to direct Supabase if configured
    }
  }

  if (isCloudSyncConfigured()) {
    const rows = await fetchCloudFeedback(100);
    if (rows !== null) {
      return { source: 'supabase', items: rows };
    }
    return {
      source: 'supabase',
      items: [],
      error: 'Could not query Supabase focus_feedback table (verify SQL schema was run).',
    };
  }

  return { source: 'none', items: [] };
}

/**
 * Syncs read status for cloud feedback items when the Owner opens their Admin Inbox.
 */
export async function markOwnerInboxReadRemote(
  ids: string[],
  hostnameOverride?: string,
  adminSecret?: string
): Promise<boolean> {
  if (ids.length === 0) return true;

  const origin = resolveBackendOrigin(hostnameOverride);
  if (origin !== null) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (adminSecret?.trim()) {
        headers['x-admin-secret'] = adminSecret.trim();
      }
      const res = await fetchWithTimeout(
        `${origin}/api/feedback`,
        {
          method: 'PATCH',
          headers,
          body: JSON.stringify({ ids }),
        },
        6000
      );
      if (res.ok) return true;
    } catch {
      // Fall through to direct Supabase
    }
  }

  if (isCloudSyncConfigured()) {
    return markCloudFeedbackRead(ids);
  }
  return false;
}
