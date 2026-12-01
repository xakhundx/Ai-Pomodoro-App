/**
 * Real Spotify Account Connection (OAuth 2.0 PKCE — 100% Client-Side Safe!)
 * Detects what you are listening to EXTERNALLY on the Spotify Desktop / Mobile App
 * and allows remote Play / Pause / Next / Previous control.
 */

const TOKEN_STORAGE_KEY = 'pomodoro-spotify-oauth-tokens';
const VERIFIER_STORAGE_KEY = 'pomodoro-spotify-pkce-verifier';
const STATE_VALUE = 'focus_arena_spotify_pkce';

export interface SpotifyLivePlayback {
  isPlaying: boolean;
  trackName: string;
  artistName: string;
  albumArt: string;
  trackUrl: string;
  deviceName?: string;
}

interface StoredSpotifyTokens {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
}

function generateRandomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const values = new Uint8Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, v => chars[v % chars.length]).join('');
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function getSpotifyRedirectUri(): string {
  return window.location.origin + window.location.pathname;
}

export function getStoredSpotifyTokens(): StoredSpotifyTokens | null {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function isSpotifyAccountConnected(): boolean {
  const tokens = getStoredSpotifyTokens();
  return Boolean(tokens?.accessToken);
}

export function disconnectSpotifyAccount(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  sessionStorage.removeItem(VERIFIER_STORAGE_KEY);
}

export async function startSpotifyPkceLogin(clientId: string): Promise<void> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error('Missing Spotify Client ID');
  }

  const verifier = generateRandomString(64);
  const challenge = await generateCodeChallenge(verifier);
  sessionStorage.setItem(VERIFIER_STORAGE_KEY, verifier);

  const scopes = [
    'user-read-currently-playing',
    'user-read-playback-state',
    'user-modify-playback-state',
  ].join(' ');

  const params = new URLSearchParams({
    client_id: cleanClientId,
    response_type: 'code',
    redirect_uri: getSpotifyRedirectUri(),
    code_challenge_method: 'S256',
    code_challenge: challenge,
    scope: scopes,
    state: STATE_VALUE,
  });

  window.location.href = `https://accounts.spotify.com/authorize?${params.toString()}`;
}

export async function handleSpotifyOAuthCallback(clientId: string): Promise<boolean> {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('code');
  const state = params.get('state');
  if (!code || state !== STATE_VALUE) return false;

  const verifier = sessionStorage.getItem(VERIFIER_STORAGE_KEY);
  if (!verifier || !clientId.trim()) return false;

  try {
    const body = new URLSearchParams({
      client_id: clientId.trim(),
      grant_type: 'authorization_code',
      code,
      redirect_uri: getSpotifyRedirectUri(),
      code_verifier: verifier,
    });

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });

    const data = await res.json();
    if (!res.ok || !data.access_token) {
      console.warn('Spotify PKCE token exchange failed:', data);
      return false;
    }

    const stored: StoredSpotifyTokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 60_000,
    };
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(stored));
    sessionStorage.removeItem(VERIFIER_STORAGE_KEY);
    window.history.replaceState({}, '', window.location.pathname);
    return true;
  } catch (err) {
    console.warn('Spotify OAuth callback error:', err);
    return false;
  }
}

async function getValidAccessToken(clientId: string): Promise<string | null> {
  const tokens = getStoredSpotifyTokens();
  if (!tokens?.accessToken) return null;

  if (Date.now() < tokens.expiresAt) {
    return tokens.accessToken;
  }

  if (!tokens.refreshToken || !clientId.trim()) {
    disconnectSpotifyAccount();
    return null;
  }

  try {
    const body = new URLSearchParams({
      client_id: clientId.trim(),
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
    });

    const res = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      disconnectSpotifyAccount();
      return null;
    }

    const refreshed: StoredSpotifyTokens = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || tokens.refreshToken,
      expiresAt: Date.now() + (data.expires_in || 3600) * 1000 - 60_000,
    };
    localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(refreshed));
    return refreshed.accessToken;
  } catch {
    return null;
  }
}

export async function fetchExternalSpotifyPlayback(
  clientId: string
): Promise<SpotifyLivePlayback | null> {
  const token = await getValidAccessToken(clientId);
  if (!token) return null;

  try {
    const res = await fetch('https://api.spotify.com/v1/me/player', {
      headers: { Authorization: `Bearer ${token}` },
    });

    // 204 means Spotify is open/idle with no active playback
    if (res.status === 204) return null;
    if (res.status === 401) {
      disconnectSpotifyAccount();
      return null;
    }
    if (!res.ok) return null;

    const data = await res.json();
    if (!data?.item) return null;

    return {
      isPlaying: Boolean(data.is_playing),
      trackName: data.item.name || 'Unknown Track',
      artistName: Array.isArray(data.item.artists)
        ? data.item.artists.map((a: any) => a.name).join(', ')
        : 'Spotify',
      albumArt: data.item.album?.images?.[2]?.url || data.item.album?.images?.[0]?.url || '',
      trackUrl: data.item.external_urls?.spotify || 'https://open.spotify.com',
      deviceName: data.device?.name || 'Spotify App',
    };
  } catch {
    return null;
  }
}

export async function controlExternalSpotify(
  clientId: string,
  action: 'play' | 'pause' | 'next' | 'previous'
): Promise<boolean> {
  const token = await getValidAccessToken(clientId);
  if (!token) return false;

  try {
    const method = action === 'play' || action === 'pause' ? 'PUT' : 'POST';
    const res = await fetch(`https://api.spotify.com/v1/me/player/${action}`, {
      method,
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.ok || res.status === 204;
  } catch {
    return false;
  }
}
