import { APP_CONFIG } from '../config/appConfig';
import type { AdminNotification } from '../types/app';
import type { Task } from './gemini';

export interface CloudFocusDayLog {
  date: string;
  minutes: number;
  sessions: number;
  tasksCompleted: number;
}

export interface CloudSyncSnapshot {
  username: string;
  tasks: Task[];
  activeTaskId?: string | null;
  powerLevel: number;
  focusHistory: CloudFocusDayLog[];
  unlockedAchievementIds: string[];
  claimedBonusThemeId: string | null;
  activeThemeId: string;
  workDuration: number;
  breakDuration: number;
  updatedAt: string;
}

export interface LiveOnlineUser {
  visitorId: string;
  username: string;
  activeTheme: string;
  isFocusing: boolean;
  lastSeenAt: string;
}

function getSupabaseConfig(): { url: string; anonKey: string } {
  const storage = typeof localStorage !== 'undefined' ? localStorage : null;
  const url = (
    (import.meta as any).env?.VITE_SUPABASE_URL ||
    storage?.getItem('pomodoro-supabase-url') ||
    APP_CONFIG.SUPABASE_URL ||
    ''
  )
    .trim()
    .replace(/\/$/, '');

  const anonKey = (
    (import.meta as any).env?.VITE_SUPABASE_ANON_KEY ||
    storage?.getItem('pomodoro-supabase-anon-key') ||
    APP_CONFIG.SUPABASE_ANON_KEY ||
    ''
  ).trim();

  return { url, anonKey };
}

export function isCloudSyncConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return Boolean(url && anonKey);
}

/**
 * Derives a deterministic privacy-safe account key from Username + 4-digit Sync PIN
 * (NO email address required!).
 */
export async function deriveSyncAccountKey(username: string, pin: string): Promise<string> {
  const cleanUser = username.trim().toLowerCase();
  const cleanPin = pin.trim();
  const input = `focus-arena-v1:${cleanUser}:${cleanPin}`;
  const encoded = new TextEncoder().encode(input);
  const hashBuf = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 32);
}

/**
 * Sends a real-time active presence heartbeat (username-only, NO emails) so Active Users
 * reflects only people who are actually online right now (within last 90 seconds).
 */
export async function sendPresenceHeartbeat(params: {
  visitorId: string;
  username: string;
  activeTheme: string;
  isFocusing: boolean;
}): Promise<void> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return;

  try {
    await fetch(`${url}/rest/v1/focus_presence?on_conflict=visitor_id`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        visitor_id: params.visitorId,
        username: params.username || 'FocusWarrior',
        active_theme: params.activeTheme,
        is_focusing: params.isFocusing,
        last_seen_at: new Date().toISOString(),
      }),
      keepalive: true,
    });
  } catch {
    // Non-blocking heartbeat
  }
}

export async function removePresenceHeartbeat(visitorId: string): Promise<void> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return;

  try {
    await fetch(
      `${url}/rest/v1/focus_presence?visitor_id=eq.${encodeURIComponent(visitorId)}`,
      {
        method: 'DELETE',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        keepalive: true,
      }
    );
  } catch {
    // Non-blocking cleanup
  }
}

export async function fetchRealTimeOnlineUsers(): Promise<LiveOnlineUser[] | null> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;

  try {
    const cutoff = new Date(Date.now() - 95_000).toISOString();
    const res = await fetch(
      `${url}/rest/v1/focus_presence?select=visitor_id,username,active_theme,is_focusing,last_seen_at&last_seen_at=gte.${encodeURIComponent(
        cutoff
      )}&order=last_seen_at.desc&limit=50`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows)) return null;
    return rows.map((r: any) => ({
      visitorId: r.visitor_id,
      username: r.username || 'FocusWarrior',
      activeTheme: r.active_theme || 'Dragon Ball',
      isFocusing: Boolean(r.is_focusing),
      lastSeenAt: r.last_seen_at,
    }));
  } catch {
    return null;
  }
}

/**
 * Push user tasks, power level, streaks, achievements & bonus theme to Supabase Cloud
 */
export async function pushCloudProfileSnapshot(
  accountKey: string,
  snapshot: CloudSyncSnapshot
): Promise<boolean> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey || !accountKey) return false;

  try {
    const res = await fetch(`${url}/rest/v1/focus_profiles?on_conflict=account_key`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify({
        account_key: accountKey,
        username: snapshot.username,
        payload: snapshot,
        updated_at: snapshot.updatedAt,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Pull user tasks, power level, streaks, achievements & bonus theme from Supabase Cloud
 */
export async function pullCloudProfileSnapshot(
  accountKey: string
): Promise<CloudSyncSnapshot | null> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey || !accountKey) return null;

  try {
    const res = await fetch(
      `${url}/rest/v1/focus_profiles?select=payload&account_key=eq.${encodeURIComponent(
        accountKey
      )}&limit=1`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    if (Array.isArray(rows) && rows[0]?.payload) {
      return rows[0].payload as CloudSyncSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export interface CloudFeedbackEntry {
  id: string;
  type: 'feedback' | 'survey' | 'new_user';
  nickname: string;
  contactEmail: string;
  isGuest: boolean;
  rating?: number;
  favoriteTheme?: string;
  featureRequest?: string;
  message: string;
  activeTheme?: string;
  sourceHost?: string;
  createdAtIso: string;
}

/**
 * Inserts a user or Guest feedback/survey record into Supabase `focus_feedback`
 * so it appears in the Owner's cross-device Admin Inbox.
 */
export async function submitCloudFeedback(entry: CloudFeedbackEntry): Promise<boolean> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return false;

  try {
    const res = await fetch(`${url}/rest/v1/focus_feedback`, {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify({
        id: entry.id,
        type: entry.type,
        nickname: entry.nickname,
        contact_email: entry.contactEmail,
        is_guest: entry.isGuest,
        rating: typeof entry.rating === 'number' ? entry.rating : null,
        favorite_theme: entry.favoriteTheme || null,
        feature_request: entry.featureRequest || null,
        message: entry.message,
        active_theme: entry.activeTheme || null,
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

/**
 * Fetches cross-device feedback & survey submissions from Supabase `focus_feedback`
 * for the Owner's Admin Inbox.
 */
export async function fetchCloudFeedback(limit = 100): Promise<AdminNotification[] | null> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;

  try {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    const res = await fetch(
      `${url}/rest/v1/focus_feedback?select=id,type,nickname,contact_email,is_guest,rating,favorite_theme,feature_request,message,active_theme,source_host,read,created_at&order=created_at.desc&limit=${safeLimit}`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows)) return null;
    return rows.map((r: any) => {
      const iso = typeof r.created_at === 'string' ? r.created_at : new Date().toISOString();
      const parsedDate = new Date(iso);
      const createdAtDisplay = Number.isNaN(parsedDate.getTime())
        ? iso
        : parsedDate.toLocaleString();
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
        createdAt: createdAtDisplay,
        createdAtIso: iso,
        read: Boolean(r.read),
        syncedFromCloud: true,
        deliveryStatus: 'delivered',
      } as AdminNotification;
    });
  } catch {
    return null;
  }
}

/**
 * Marks cross-device feedback items as read in Supabase `focus_feedback`.
 */
export async function markCloudFeedbackRead(ids: string[]): Promise<boolean> {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey || ids.length === 0) return false;

  const cleanIds = ids
    .map(id => id.trim())
    .filter(id => /^[a-zA-Z0-9_-]{3,80}$/.test(id))
    .slice(0, 100);
  if (cleanIds.length === 0) return false;

  try {
    const filter = `(${cleanIds.join(',')})`;
    const res = await fetch(
      `${url}/rest/v1/focus_feedback?id=in.${encodeURIComponent(filter)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({ read: true }),
      }
    );
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Zero-Backend Instant Cross-Device Transfer Code (works even before Supabase is configured!)
 * Lets users copy a compact Sync Link / Code from their laptop and paste/open on their phone.
 */
export function encodePortableSyncCode(snapshot: CloudSyncSnapshot): string {
  const json = JSON.stringify(snapshot);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'FA1-' + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodePortableSyncCode(code: string): CloudSyncSnapshot | null {
  try {
    let clean = code.trim();
    // Allow normal users to paste the entire Magic Sync Link URL directly
    if (clean.includes('sync=')) {
      try {
        const parsedUrl = new URL(clean);
        const syncParam = parsedUrl.searchParams.get('sync');
        if (syncParam) clean = syncParam.trim();
      } catch {
        const idx = clean.indexOf('sync=');
        if (idx >= 0) {
          clean = decodeURIComponent(clean.slice(idx + 5).split('&')[0]).trim();
        }
      }
    }
    const rawB64 = clean.startsWith('FA1-') ? clean.slice(4) : clean;
    const padded = rawB64.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (parsed && Array.isArray(parsed.tasks)) {
      return parsed as CloudSyncSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}
