import { APP_CONFIG } from '../config/appConfig';
import type { MusicPreset } from '../types/app';
import type { SoundscapeType } from '../services/soundscapes';

export const MUSIC_PRESETS: MusicPreset[] = [
  {
    id: 'lofi-focus',
    label: '🎧 Lo-Fi Beats',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    platform: 'Spotify',
  },
  {
    id: 'anime-hype',
    label: '🔥 Anime & Hype',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DX0hWmn8d5pRe?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/defcon-128-mp3',
    platform: 'Spotify',
  },
  {
    id: 'synthwave',
    label: '🤖 Synthwave',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DXdLEN7aqioXM?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/spacestation-128-mp3',
    platform: 'Spotify',
  },
  {
    id: 'peaceful-piano',
    label: '🎹 Peaceful Piano',
    embedUrl:
      'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/dronezone-128-mp3',
    platform: 'Spotify',
  },
];

export const SOUNDSCAPE_LABELS: Record<SoundscapeType, string> = {
  off: 'Off',
  rain: 'Rain',
  brown: 'Brown Noise',
  lofi: 'Lo-Fi Glow',
};

export function convertToMusicEmbedUrl(rawUrl: string): string | null {
  const url = rawUrl.trim();
  if (!url) return null;
  if (url.includes('open.spotify.com/embed/') || url.includes('embed.music.apple.com/')) {
    return url;
  }
  if (url.includes('open.spotify.com/')) {
    const clean = url.split('?')[0];
    return clean.replace('open.spotify.com/', 'open.spotify.com/embed/') + '?utm_source=generator&theme=0';
  }
  if (url.includes('music.apple.com/')) {
    return url.replace('music.apple.com/', 'embed.music.apple.com/');
  }
  return null;
}

export function getSpotifyUriFromUrl(url: string): string {
  const match = url.match(
    /spotify\.com\/(?:embed\/)?(playlist|track|album|artist|episode|show)\/([a-zA-Z0-9]+)/
  );
  if (match) {
    return `spotify:${match[1]}:${match[2]}`;
  }
  return 'spotify:playlist:37i9dQZF1DWZeKCadgRdKQ';
}

export function getSpotifyWebUrl(url: string): string {
  const match = url.match(
    /spotify\.com\/(?:embed\/)?(playlist|track|album|artist|episode|show)\/([a-zA-Z0-9]+)/
  );
  if (match) {
    return `https://open.spotify.com/${match[1]}/${match[2]}`;
  }
  return 'https://open.spotify.com';
}

export function playSound(type: 'ding' | 'hum' | 'achievement' | 'over9000') {
  try {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    const ctx = (window as any).__pomoAudioCtx || new AudioContextClass();
    (window as any).__pomoAudioCtx = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const playTone = (
      freq: number,
      startOffset: number,
      duration: number,
      wave: OscillatorType = 'sine',
      peakGain = 0.12
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffset);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
      gain.gain.linearRampToValueAtTime(peakGain, ctx.currentTime + startOffset + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + startOffset);
      osc.stop(ctx.currentTime + startOffset + duration);
    };

    if (type === 'ding') {
      playTone(659.25, 0, 0.18, 'sine', 0.08);
      playTone(880, 0.08, 0.3, 'sine', 0.1);
    } else if (type === 'hum') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(55, ctx.currentTime + 1.4);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.14, ctx.currentTime + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 1.4);
    } else if (type === 'achievement') {
      playTone(523.25, 0, 0.22, 'triangle', 0.12);
      playTone(659.25, 0.12, 0.22, 'triangle', 0.12);
      playTone(783.99, 0.24, 0.45, 'triangle', 0.15);
    } else if (type === 'over9000') {
      playTone(523.25, 0, 0.2, 'sawtooth', 0.1);
      playTone(659.25, 0.12, 0.2, 'sawtooth', 0.1);
      playTone(783.99, 0.24, 0.2, 'sawtooth', 0.12);
      playTone(1046.5, 0.38, 0.35, 'sawtooth', 0.15);
      playTone(1318.5, 0.55, 0.85, 'triangle', 0.18);
    }
  } catch (e) {
    console.error('Audio failed', e);
  }
}

export async function sendEmailToOwner(
  subject: string,
  payload: Record<string, string | number>,
  webhookUrl?: string
): Promise<{ ok: boolean; needsActivation?: boolean; message?: string }> {
  let ok = false;
  let needsActivation = false;
  let message = '';

  const target = (APP_CONFIG.FORMSUBMIT_ENDPOINT || APP_CONFIG.OWNER_EMAIL).trim();
  const safePayload: Record<string, string | number> = { ...payload };
  // Never pass placeholder non-email strings as FormSubmit _replyto
  if (typeof safePayload._replyto === 'string' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(safePayload._replyto)) {
    delete safePayload._replyto;
  }

  try {
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(target)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        _subject: subject,
        _template: 'table',
        _captcha: 'false',
        ...safePayload,
      }),
    });
    const data = await res.json().catch(() => null);
    message = typeof data?.message === 'string' ? data.message : '';
    ok = res.ok && (data?.success === true || data?.success === 'true');
    needsActivation = !ok && /activat/i.test(message);
  } catch {
    message = 'Network error reaching email relay.';
  }

  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify(safePayload),
      });
      ok = true;
    } catch {
      // Non-blocking fallback
    }
  }

  return { ok, needsActivation, message };
}
