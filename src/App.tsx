import React, { useState, useEffect, useRef, useMemo, Suspense } from 'react';
import {
  askGemini,
  buildDynamicPersonaGreeting,
  ChatTurn,
  Task,
} from './services/gemini';
import {
  AppTheme,
  AchievementMilestone,
  PRESET_THEMES,
  resolveThemeFromPrompt,
  enrichCustomThemeWithLiveLore,
} from './themes/themeEngine';
import { APP_CONFIG } from './config/appConfig';
import { getOrCreateVisitorId, trackAnonymousEvent } from './services/analytics';
import { soundscapeEngine, SoundscapeType } from './services/soundscapes';
import {
  SpotifyLivePlayback,
  startSpotifyPkceLogin,
  handleSpotifyOAuthCallback,
  isSpotifyAccountConnected,
  disconnectSpotifyAccount,
  fetchExternalSpotifyPlayback,
  controlExternalSpotify,
  getSpotifyRedirectUri,
} from './services/spotifyAuth';
import {
  LiveOnlineUser,
  CloudSyncSnapshot,
  isCloudSyncConfigured,
  deriveSyncAccountKey,
  sendPresenceHeartbeat,
  removePresenceHeartbeat,
  fetchRealTimeOnlineUsers,
  pushCloudProfileSnapshot,
  pullCloudProfileSnapshot,
  encodePortableSyncCode,
  decodePortableSyncCode,
} from './services/cloudSync';
import './index.css';

// Code-split heavy Three.js / WebGL 3D Core so initial mobile & desktop UI loads instantaneously
const AvatarCanvas = React.lazy(() => import('./components/AvatarCanvas'));

interface UserProfile {
  nickname: string;
  gmail: string; // Optional — no longer required!
  visitorId?: string;
  isGuest?: boolean;
  syncPin?: string;
  accountKey?: string;
  claimedBonusThemeId?: string | null;
  interestPrompt: string;
  joinedAt: string;
  lastActive: string;
}

interface FocusDayLog {
  date: string; // YYYY-MM-DD
  minutes: number;
  sessions: number;
  tasksCompleted: number;
}

interface AdminNotification {
  id: string;
  type: 'feedback' | 'survey' | 'new_user';
  nickname: string;
  gmail: string;
  rating?: number;
  favoriteTheme?: string;
  featureRequest?: string;
  message: string;
  createdAt: string;
  read: boolean;
}

interface MusicPreset {
  id: string;
  label: string;
  embedUrl: string;
  streamUrl: string;
  platform: 'Spotify' | 'Apple Music';
}

const MUSIC_PRESETS: MusicPreset[] = [
  {
    id: 'lofi-focus',
    label: '🎧 Lo-Fi Beats',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DWZeKCadgRdKQ?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/groovesalad-128-mp3',
    platform: 'Spotify',
  },
  {
    id: 'anime-hype',
    label: '🔥 Anime & Hype',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX0hWmn8d5pRe?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/defcon-128-mp3',
    platform: 'Spotify',
  },
  {
    id: 'synthwave',
    label: '🤖 Synthwave',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DXdLEN7aqioXM?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/spacestation-128-mp3',
    platform: 'Spotify',
  },
  {
    id: 'peaceful-piano',
    label: '🎹 Peaceful Piano',
    embedUrl: 'https://open.spotify.com/embed/playlist/37i9dQZF1DX4sWSpwq3LiO?utm_source=generator&theme=0',
    streamUrl: 'https://ice1.somafm.com/dronezone-128-mp3',
    platform: 'Spotify',
  },
];

function convertToMusicEmbedUrl(rawUrl: string): string | null {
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

/**
 * Sends real email notifications to ammar.akhund2017@gmail.com via FormSubmit AJAX
 * and optional Google Apps Script webhook.
 */
async function sendEmailToOwner(
  subject: string,
  payload: Record<string, string | number>,
  webhookUrl?: string
) {
  try {
    await fetch(`https://formsubmit.co/ajax/${APP_CONFIG.OWNER_EMAIL}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        _subject: subject,
        _template: 'box',
        ...payload,
      }),
    });
  } catch {
    // Non-blocking fallback
  }

  if (webhookUrl) {
    fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  }
}

function App() {
  // 1. User Onboarding & Gmail Sign-In State
  const [userProfile, setUserProfile] = useState<UserProfile | null>(() => {
    const saved = localStorage.getItem('pomodoro-user-profile');
    if (!saved) return null;
    try {
      return JSON.parse(saved);
    } catch {
      return null;
    }
  });

  const [userRegistry, setUserRegistry] = useState<UserProfile[]>(() => {
    const saved = localStorage.getItem('pomodoro-user-registry');
    if (!saved) return [];
    try {
      return JSON.parse(saved);
    } catch {
      return [];
    }
  });

  // Check if current signed-in user is the Owner (Ammar Akhund)
  const isOwner =
    userProfile?.gmail?.trim().toLowerCase() === APP_CONFIG.OWNER_EMAIL.toLowerCase();

  // Admin Notifications Inbox State (for Ammar Akhund)
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>(() => {
    const saved = localStorage.getItem('pomodoro-admin-notifications');
    if (!saved) return [];
    try {
      return JSON.parse(saved);
    } catch {
      return [];
    }
  });
  const [showAdminInboxModal, setShowAdminInboxModal] = useState(false);
  const [adminInboxTab, setAdminInboxTab] = useState<'inbox' | 'setup'>('inbox');
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  // Accessibility & Visual Comfort Preferences (Persisted locally)
  const [a11yLargeText, setA11yLargeText] = useState<boolean>(
    () => localStorage.getItem('pomodoro-a11y-large-text') === 'true'
  );
  const [a11yHighContrast, setA11yHighContrast] = useState<boolean>(
    () => localStorage.getItem('pomodoro-a11y-high-contrast') === 'true'
  );
  const [a11yReduceMotion, setA11yReduceMotion] = useState<boolean>(() => {
    const saved = localStorage.getItem('pomodoro-a11y-reduce-motion');
    if (saved !== null) return saved === 'true';
    return typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('a11y-large-text', a11yLargeText);
    root.classList.toggle('a11y-high-contrast', a11yHighContrast);
    root.classList.toggle('a11y-reduce-motion', a11yReduceMotion);
    localStorage.setItem('pomodoro-a11y-large-text', String(a11yLargeText));
    localStorage.setItem('pomodoro-a11y-high-contrast', String(a11yHighContrast));
    localStorage.setItem('pomodoro-a11y-reduce-motion', String(a11yReduceMotion));
  }, [a11yLargeText, a11yHighContrast, a11yReduceMotion]);

  const addAdminNotification = (notif: Omit<AdminNotification, 'id' | 'createdAt' | 'read'>) => {
    const fullNotif: AdminNotification = {
      ...notif,
      id: Date.now().toString() + Math.random().toString(36).slice(2, 6),
      createdAt: new Date().toLocaleString(),
      read: false,
    };
    setAdminNotifications(prev => {
      const updated = [fullNotif, ...prev];
      localStorage.setItem('pomodoro-admin-notifications', JSON.stringify(updated));
      return updated;
    });
  };

  const unreadAdminCount = adminNotifications.filter(n => !n.read).length;

  // Anonymous Privacy-First Visitor ID (Tracks Active Users Without Requiring Email!)
  const visitorId = useMemo(() => getOrCreateVisitorId(), []);

  // Onboarding Form Inputs (Supports Guest Mode + Optional Email + 1 Free Bonus Paid World!)
  const [showOnboardingModal, setShowOnboardingModal] = useState<boolean>(() => !userProfile);
  const [nicknameInput, setNicknameInput] = useState(userProfile?.nickname || '');
  const [gmailInput, setGmailInput] = useState(userProfile?.gmail || '');
  const [themePromptInput, setThemePromptInput] = useState(
    userProfile?.interestPrompt || localStorage.getItem('pomodoro-theme-prompt') || 'Dragon Ball'
  );
  const [onboardingError, setOnboardingError] = useState('');

  // 1 Free Bonus Paid Theme Selection (Dragon Ball + 1 Paid Theme Free Forever!)
  const [claimedBonusThemeId, setClaimedBonusThemeId] = useState<string | null>(
    () => userProfile?.claimedBonusThemeId || localStorage.getItem('pomodoro-bonus-theme-id') || null
  );
  const [onboardingBonusChoice, setOnboardingBonusChoice] = useState<string>(
    () => userProfile?.claimedBonusThemeId || localStorage.getItem('pomodoro-bonus-theme-id') || 'sololeveling'
  );

  // Active Modals & Docks
  const [showThemeModal, setShowThemeModal] = useState(false);
  const [showFeedbackModal, setShowFeedbackModal] = useState(false);
  const [showGoogleSurveyModal, setShowGoogleSurveyModal] = useState(false);
  const [showAchievementsModal, setShowAchievementsModal] = useState(false);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [showMusicDock, setShowMusicDock] = useState(false);
  const [showReminderSyncModal, setShowReminderSyncModal] = useState(false);
  const [showProModal, setShowProModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState<null | 'privacy' | 'terms' | 'refund'>(null);

  // Mobile Bottom Tab Navigation (< 768px)
  const [mobileTab, setMobileTab] = useState<'focus' | 'tasks' | 'coach'>('focus');

  // Native Web Audio Ambient Focus Soundscapes (Zero Spotify Login Needed)
  const [activeSoundscape, setActiveSoundscape] = useState<SoundscapeType>('off');
  const [soundscapeVolume, setSoundscapeVolume] = useState<number>(0.38);

  const handleSelectSoundscape = (type: SoundscapeType) => {
    const next = activeSoundscape === type ? 'off' : type;
    setActiveSoundscape(next);
    soundscapeEngine.setVolume(soundscapeVolume);
    soundscapeEngine.start(next);
    trackAnonymousEvent('soundscape_changed', { soundscape: next });
  };

  useEffect(() => {
    soundscapeEngine.setVolume(soundscapeVolume);
  }, [soundscapeVolume]);

  useEffect(() => {
    return () => {
      soundscapeEngine.stop();
    };
  }, []);

  // Auto-Start Next Pomodoro Session Preference
  const [autoStartNext, setAutoStartNext] = useState<boolean>(
    () => localStorage.getItem('pomodoro-auto-start') === 'true'
  );

  // Focus Analytics & Daily Study Streak History
  const [focusHistory, setFocusHistory] = useState<FocusDayLog[]>(() => {
    const saved = localStorage.getItem('pomodoro-focus-history');
    if (!saved) return [];
    try {
      return JSON.parse(saved);
    } catch {
      return [];
    }
  });

  const getTodayKey = () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const logFocusActivity = (deltaMinutes: number, deltaSessions: number, deltaTasks: number) => {
    const todayKey = getTodayKey();
    setFocusHistory(prev => {
      const idx = prev.findIndex(item => item.date === todayKey);
      let updated: FocusDayLog[];
      if (idx >= 0) {
        updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          minutes: updated[idx].minutes + deltaMinutes,
          sessions: updated[idx].sessions + deltaSessions,
          tasksCompleted: updated[idx].tasksCompleted + deltaTasks,
        };
      } else {
        updated = [
          ...prev.slice(-29),
          {
            date: todayKey,
            minutes: deltaMinutes,
            sessions: deltaSessions,
            tasksCompleted: deltaTasks,
          },
        ];
      }
      localStorage.setItem('pomodoro-focus-history', JSON.stringify(updated));
      return updated;
    });
  };

  const focusMetrics = useMemo(() => {
    const todayKey = getTodayKey();
    const todayLog = focusHistory.find(d => d.date === todayKey);
    const totalMinutes = focusHistory.reduce((acc, d) => acc + d.minutes, 0);
    const totalSessions = focusHistory.reduce((acc, d) => acc + d.sessions, 0);
    const totalTasksDone = focusHistory.reduce((acc, d) => acc + d.tasksCompleted, 0);

    // Calculate consecutive-day study streak
    const activeDates = new Set(
      focusHistory.filter(d => d.minutes > 0 || d.tasksCompleted > 0).map(d => d.date)
    );
    let streak = 0;
    const cursor = new Date();
    if (!activeDates.has(todayKey)) {
      cursor.setDate(cursor.getDate() - 1);
    }
    for (let i = 0; i < 365; i++) {
      const k = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(
        cursor.getDate()
      ).padStart(2, '0')}`;
      if (activeDates.has(k)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    // Last 7 days bar chart data
    const last7Days: { label: string; date: string; minutes: number }[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const dt = new Date();
      dt.setDate(dt.getDate() - offset);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      const found = focusHistory.find(d => d.date === k);
      last7Days.push({
        label: dt.toLocaleDateString(undefined, { weekday: 'short' }),
        date: k,
        minutes: found ? found.minutes : 0,
      });
    }

    return {
      todayMinutes: todayLog?.minutes || 0,
      todaySessions: todayLog?.sessions || 0,
      totalMinutes,
      totalSessions,
      totalTasksDone,
      streak,
      last7Days,
    };
  }, [focusHistory]);

  // Real-time AI Theme Synthesis Loading Overlay
  const [isGeneratingTheme, setIsGeneratingTheme] = useState(false);
  const [themeGenStage, setThemeGenStage] = useState('');
  const [themeGenProgress, setThemeGenProgress] = useState(0);
  const [welcomeThemeBanner, setWelcomeThemeBanner] = useState<string | null>(null);

  // Per-Email + Visitor Pro Tier Status & Stripe Checkout State ($1.99/mo or $14.99/yr)
  const [proEmails, setProEmails] = useState<string[]>(() => {
    const saved = localStorage.getItem('pomodoro-pro-emails');
    if (!saved) return [];
    try {
      return JSON.parse(saved);
    } catch {
      return [];
    }
  });
  const [proVisitorUnlocked, setProVisitorUnlocked] = useState<boolean>(
    () => localStorage.getItem('pomodoro-pro-visitor') === 'true'
  );
  const [lockedThemeAttempt, setLockedThemeAttempt] = useState<AppTheme | null>(null);
  const [proBillingCycle, setProBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [stripeCheckoutLoading, setStripeCheckoutLoading] = useState(false);
  const [stripeStatusNotice, setStripeStatusNotice] = useState<string | null>(null);

  const currentGmailLower = userProfile?.gmail?.trim().toLowerCase() || '';
  const isProMember =
    isOwner ||
    proVisitorUnlocked ||
    (currentGmailLower ? proEmails.includes(currentGmailLower) : false);

  const isThemeUnlockedForUser = (
    themeId: string,
    overrideEmail?: string,
    overrideBonusId?: string | null
  ): boolean => {
    if (themeId === 'dragonball') return true;
    const bonusId = overrideBonusId !== undefined ? overrideBonusId : claimedBonusThemeId;
    if (bonusId && themeId === bonusId) return true;
    const checkEmail = (overrideEmail ?? currentGmailLower).trim().toLowerCase();
    if (checkEmail && checkEmail === APP_CONFIG.OWNER_EMAIL.toLowerCase()) return true;
    if (checkEmail && proEmails.includes(checkEmail)) return true;
    if (proVisitorUnlocked) return true;
    return false;
  };

  const unlockProForCurrentUser = (emailToUnlock?: string) => {
    const targetEmail = (emailToUnlock || currentGmailLower).trim().toLowerCase();
    setProVisitorUnlocked(true);
    localStorage.setItem('pomodoro-pro-visitor', 'true');
    if (!targetEmail) return;
    setProEmails(prev => {
      if (prev.includes(targetEmail)) return prev;
      const updated = [...prev, targetEmail];
      localStorage.setItem('pomodoro-pro-emails', JSON.stringify(updated));
      return updated;
    });
  };

  const [stripeCheckoutUrl, setStripeCheckoutUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-stripe-url') || APP_CONFIG.PRO_CHECKOUT_URL
  );
  const [stripeAnnualUrl, setStripeAnnualUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-stripe-annual-url') || APP_CONFIG.PRO_ANNUAL_CHECKOUT_URL
  );
  const [stripePortalUrl, setStripePortalUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-stripe-portal-url') || APP_CONFIG.STRIPE_BILLING_PORTAL_URL
  );

  // Start Verified Stripe Checkout (Serverless API on Vercel, with Stripe Payment Link fallback)
  const handleStripeCheckout = async (plan: 'monthly' | 'annual') => {
    setStripeStatusNotice(null);
    const directPaymentLink = plan === 'annual' ? stripeAnnualUrl : stripeCheckoutUrl;

    setStripeCheckoutLoading(true);
    try {
      const res = await fetch('/api/create-checkout-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          email: currentGmailLower || undefined,
          visitorId,
          returnUrl: window.location.origin + window.location.pathname,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.url) {
          trackAnonymousEvent('checkout_started', { plan, via: 'stripe_api' });
          window.location.href = data.url;
          return;
        }
      }
    } catch {
      // Static GitHub Pages hosting falls through to Stripe Payment Link
    } finally {
      setStripeCheckoutLoading(false);
    }

    if (directPaymentLink) {
      trackAnonymousEvent('checkout_started', { plan, via: 'stripe_payment_link' });
      window.open(directPaymentLink, '_blank', 'noopener,noreferrer');
      return;
    }

    setStripeStatusNotice(
      isOwner
        ? 'Add your Stripe Payment Links in Admin Inbox → Creator Setup to activate live checkout.'
        : 'Pro checkout is opening soon! In the meantime, enjoy Dragon Ball Super + your 1 Free Bonus World.'
    );
  };

  const handleOpenBillingPortal = async () => {
    if (stripePortalUrl) {
      window.open(stripePortalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (currentGmailLower) {
      try {
        const res = await fetch('/api/create-portal-session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: currentGmailLower,
            returnUrl: window.location.href,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.url) {
            window.location.href = data.url;
            return;
          }
        }
      } catch {
        // Fallback notice below
      }
    }
    setStripeStatusNotice(
      `To manage or cancel a subscription anytime, use the link in your Stripe receipt email or contact ${APP_CONFIG.OWNER_EMAIL}.`
    );
  };

  // Sign Out / Switch Account cleanly
  const handleSignOut = () => {
    void removePresenceHeartbeat(visitorId);
    soundscapeEngine.stop();
    setActiveSoundscape('off');
    setIsRunning(false);
    localStorage.removeItem('pomodoro-user-profile');
    localStorage.removeItem('pomodoro-sync-account-key');
    setUserProfile(null);
    setAccountSyncKey('');
    setNicknameInput('');
    setSyncPinInput('');
    setGmailInput('');
    setOnboardingError('');
    setShowAccountModal(false);
    setShowOnboardingModal(true);
    trackAnonymousEvent('user_signed_out');
  };

  // Verify Stripe Return (?pro=success) cleanly (verifies session_id on Vercel if present)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('pro') === 'success') {
      const sessionId = params.get('session_id');
      const activate = (verifiedEmail?: string) => {
        unlockProForCurrentUser(verifiedEmail || currentGmailLower);
        setWelcomeThemeBanner(
          `🎉 Welcome to Focus Arena PRO! All 14+ 4K Worlds & Custom Themes are now unlocked!`
        );
        trackAnonymousEvent('pro_unlocked', { via: sessionId ? 'stripe_verified' : 'payment_link' });
        window.history.replaceState({}, '', window.location.pathname);
      };

      if (sessionId) {
        fetch(`/api/stripe-webhook?session_id=${encodeURIComponent(sessionId)}`)
          .then(r => (r.ok ? r.json() : null))
          .then(data => {
            if (data?.verified) {
              activate(data.email || currentGmailLower);
            } else {
              activate(currentGmailLower);
            }
          })
          .catch(() => activate(currentGmailLower));
      } else {
        activate(currentGmailLower);
      }
    }
  }, [currentGmailLower]);

  // Anonymous Active User Ping on App Load (No Email Needed to Count Active Users!)
  useEffect(() => {
    trackAnonymousEvent('session_start', {
      is_guest: !userProfile?.gmail,
      has_profile: Boolean(userProfile),
    });
  }, []);

  // Task Privacy Screen Toggle (Blurs/Hides all written tasks with 1 click!)
  const [isTasksPrivate, setIsTasksPrivate] = useState<boolean>(
    () => localStorage.getItem('pomodoro-tasks-private') === 'true'
  );
  const toggleTasksPrivacy = () => {
    setIsTasksPrivate(prev => {
      const next = !prev;
      localStorage.setItem('pomodoro-tasks-private', String(next));
      if (next) setHoveredTaskId(null);
      return next;
    });
  };

  // Username-Only Cross-Device Cloud Sync & Real-Time Online Presence States
  const [syncPinInput, setSyncPinInput] = useState<string>(userProfile?.syncPin || '');
  const [accountSyncKey, setAccountSyncKey] = useState<string>(
    () => userProfile?.accountKey || localStorage.getItem('pomodoro-sync-account-key') || ''
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>(
    () => (isCloudSyncConfigured() ? 'synced' : 'local')
  );
  const [liveOnlineUsers, setLiveOnlineUsers] = useState<LiveOnlineUser[]>([]);
  const [portableSyncCodeInput, setPortableSyncCodeInput] = useState('');
  const [portableSyncFeedback, setPortableSyncFeedback] = useState('');
  const [showManualTransferInput, setShowManualTransferInput] = useState(false);
  const [supabaseUrlInput, setSupabaseUrlInput] = useState<string>(
    () => localStorage.getItem('pomodoro-supabase-url') || APP_CONFIG.SUPABASE_URL
  );
  const [supabaseAnonInput, setSupabaseAnonInput] = useState<string>(
    () => localStorage.getItem('pomodoro-supabase-anon-key') || APP_CONFIG.SUPABASE_ANON_KEY
  );

  // Real Spotify Account OAuth PKCE External App Sync + Built-In Music Hub
  const [spotifyClientId, setSpotifyClientId] = useState<string>(
    () => localStorage.getItem('pomodoro-spotify-client-id') || APP_CONFIG.SPOTIFY_CLIENT_ID
  );
  const [spotifyConnected, setSpotifyConnected] = useState<boolean>(() => isSpotifyAccountConnected());
  const [spotifyLiveTrack, setSpotifyLiveTrack] = useState<SpotifyLivePlayback | null>(null);
  const [externalMusicActive, setExternalMusicActive] = useState<boolean>(
    () => localStorage.getItem('pomodoro-external-music-on') === 'true'
  );
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [activeMusicEmbed, setActiveMusicEmbed] = useState<string>(() => {
    return localStorage.getItem('pomodoro-music-embed') || MUSIC_PRESETS[0].embedUrl;
  });
  const [customMusicUrlInput, setCustomMusicUrlInput] = useState('');
  const [musicError, setMusicError] = useState('');
  const spotifyEmbedContainerRef = useRef<HTMLDivElement | null>(null);
  const spotifyControllerRef = useRef<any>(null);

  const isAppleMusicEmbed = activeMusicEmbed.includes('embed.music.apple.com');

  const toggleExternalMusicActive = () => {
    setExternalMusicActive(prev => {
      const next = !prev;
      localStorage.setItem('pomodoro-external-music-on', String(next));
      return next;
    });
  };

  // Complete Spotify OAuth PKCE redirect callback on page load
  useEffect(() => {
    if (!spotifyClientId) return;
    handleSpotifyOAuthCallback(spotifyClientId).then(connected => {
      if (connected) {
        setSpotifyConnected(true);
        setWelcomeThemeBanner('🎧 Spotify Connected! Now showing what you play on Spotify.');
        setTimeout(() => setWelcomeThemeBanner(null), 4500);
      }
    });
  }, [spotifyClientId]);

  // Poll Real External Spotify App Playback every 5s when connected
  useEffect(() => {
    if (!spotifyConnected || !spotifyClientId) {
      setSpotifyLiveTrack(null);
      return;
    }
    let cancelled = false;
    const poll = async () => {
      if (document.visibilityState === 'hidden') return;
      const track = await fetchExternalSpotifyPlayback(spotifyClientId);
      if (!cancelled) {
        setSpotifyLiveTrack(track);
        if (track) setIsMusicPlaying(track.isPlaying);
      }
    };
    void poll();
    const timer = window.setInterval(poll, 5000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [spotifyConnected, spotifyClientId]);

  const handleConnectSpotify = async () => {
    setMusicError('');
    if (!spotifyClientId.trim()) {
      window.open('https://open.spotify.com', '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      await startSpotifyPkceLogin(spotifyClientId);
    } catch {
      setMusicError('Could not connect to Spotify right now. Please try again in a moment.');
    }
  };

  const handleDisconnectSpotify = () => {
    disconnectSpotifyAccount();
    setSpotifyConnected(false);
    setSpotifyLiveTrack(null);
    setIsMusicPlaying(false);
  };

  const handleExternalSpotifyControl = async (action: 'play' | 'pause' | 'next' | 'previous') => {
    if (!spotifyConnected || !spotifyClientId) return;
    const ok = await controlExternalSpotify(spotifyClientId, action);
    if (!ok) {
      setMusicError('Start playing a song on your Spotify app first (playback controls need Spotify Premium).');
      return;
    }
    setMusicError('');
    setTimeout(async () => {
      const track = await fetchExternalSpotifyPlayback(spotifyClientId);
      setSpotifyLiveTrack(track);
      if (track) setIsMusicPlaying(track.isPlaying);
    }, 450);
  };

  // Extract Spotify URI (e.g. spotify:playlist:37i9dQZF1DWZeKCadgRdKQ) from embed URL
  const getSpotifyUriFromUrl = (url: string): string => {
    const match = url.match(/spotify\.com\/(?:embed\/)?(playlist|track|album|artist|episode|show)\/([a-zA-Z0-9]+)/);
    if (match) {
      return `spotify:${match[1]}:${match[2]}`;
    }
    return 'spotify:playlist:37i9dQZF1DWZeKCadgRdKQ';
  };

  // Standard web link that safely opens Spotify on phones (app) & laptops (browser/app)
  const getSpotifyWebUrl = (url: string): string => {
    const match = url.match(/spotify\.com\/(?:embed\/)?(playlist|track|album|artist|episode|show)\/([a-zA-Z0-9]+)/);
    if (match) {
      return `https://open.spotify.com/${match[1]}/${match[2]}`;
    }
    return 'https://open.spotify.com';
  };

  // Load Official Spotify Embed IFrame API as built-in dock player
  useEffect(() => {
    if (isAppleMusicEmbed) {
      spotifyControllerRef.current = null;
      return;
    }
    const uri = getSpotifyUriFromUrl(activeMusicEmbed);

    const initController = (IFrameAPI: any) => {
      if (!spotifyEmbedContainerRef.current) return;
      if (spotifyControllerRef.current && spotifyControllerRef.current.loadUri) {
        spotifyControllerRef.current.loadUri(uri);
        return;
      }
      IFrameAPI.createController(
        spotifyEmbedContainerRef.current,
        {
          uri,
          width: '100%',
          height: 152,
          theme: 'dark',
        },
        (EmbedController: any) => {
          spotifyControllerRef.current = EmbedController;
          EmbedController.addListener('playback_update', (e: any) => {
            if (e && e.data && typeof e.data.isPaused === 'boolean' && !spotifyConnected) {
              setIsMusicPlaying(!e.data.isPaused);
            }
          });
        }
      );
    };

    if ((window as any).SpotifyIframeApi) {
      initController((window as any).SpotifyIframeApi);
    } else {
      (window as any).onSpotifyIframeApiReady = (IFrameAPI: any) => {
        (window as any).SpotifyIframeApi = IFrameAPI;
        initController(IFrameAPI);
      };
      if (!document.getElementById('spotify-iframe-api-script')) {
        const script = document.createElement('script');
        script.id = 'spotify-iframe-api-script';
        script.src = 'https://open.spotify.com/embed/iframe-api/v1';
        script.async = true;
        document.body.appendChild(script);
      }
    }
  }, [activeMusicEmbed, spotifyConnected, isAppleMusicEmbed]);

  // Global Escape key closes any open modal or floating dock for keyboard accessibility
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showLegalModal) setShowLegalModal(null);
      else if (showAdminInboxModal) setShowAdminInboxModal(false);
      else if (showAccountModal) setShowAccountModal(false);
      else if (showStatsModal) setShowStatsModal(false);
      else if (showProModal) setShowProModal(false);
      else if (showReminderSyncModal) setShowReminderSyncModal(false);
      else if (showGoogleSurveyModal) setShowGoogleSurveyModal(false);
      else if (showFeedbackModal) setShowFeedbackModal(false);
      else if (showUsersModal) setShowUsersModal(false);
      else if (showAchievementsModal) setShowAchievementsModal(false);
      else if (showThemeModal) setShowThemeModal(false);
      else if (showMusicDock) setShowMusicDock(false);
      else if (isTasksExpanded) setIsTasksExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showLegalModal,
    showAdminInboxModal,
    showAccountModal,
    showStatsModal,
    showProModal,
    showReminderSyncModal,
    showGoogleSurveyModal,
    showFeedbackModal,
    showUsersModal,
    showAchievementsModal,
    showThemeModal,
    showMusicDock,
    isTasksExpanded,
  ]);

  const handleSelectMusicPreset = (preset: MusicPreset) => {
    setActiveMusicEmbed(preset.embedUrl);
    localStorage.setItem('pomodoro-music-embed', preset.embedUrl);
    setMusicError('');
  };

  // Top-bar Spotify/Music Sync Button: Controls real external Spotify app when connected, or opens Connect Hub!
  const handleToggleMusicButton = () => {
    if (spotifyConnected && spotifyLiveTrack) {
      void handleExternalSpotifyControl(spotifyLiveTrack.isPlaying ? 'pause' : 'play');
      return;
    }
    setShowMusicDock(prev => !prev);
  };

  // Post-Session Reminder & Calendar/OneNote Sync State
  const [sessionReminderText, setSessionReminderText] = useState<string>(
    () => localStorage.getItem('pomodoro-session-reminder') || ''
  );
  const [reminderDraftInput, setReminderDraftInput] = useState<string>(
    () => localStorage.getItem('pomodoro-session-reminder') || ''
  );
  const [reminderConfirmMsg, setReminderConfirmMsg] = useState<string>('');
  const [reminderAlertBanner, setReminderAlertBanner] = useState<string | null>(null);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string>('');

  // Webhook URL state
  const [webhookUrl, setWebhookUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-webhook-url') || APP_CONFIG.USER_TRACKING_WEBHOOK_URL
  );

  // Theme State (Free Tier defaults to Dragon Ball + 1 Free Bonus World; Pro/Owner unlocks all 14+ 4K worlds)
  const [activeTheme, setActiveTheme] = useState<AppTheme>(() => {
    const savedPrompt =
      userProfile?.interestPrompt || localStorage.getItem('pomodoro-theme-prompt') || 'Dragon Ball';
    const resolved = resolveThemeFromPrompt(savedPrompt);
    if (!isThemeUnlockedForUser(resolved.id)) {
      return PRESET_THEMES.dragonball;
    }
    return resolved;
  });

  // Ensure switching to a non-Pro account keeps Dragon Ball & their claimed Free Bonus World
  useEffect(() => {
    if (!isThemeUnlockedForUser(activeTheme.id)) {
      setActiveTheme(PRESET_THEMES.dragonball);
      setAiPersonality(PRESET_THEMES.dragonball.personas[0].id);
    }
  }, [isProMember, isOwner, claimedBonusThemeId]);

  // Apply CSS Theme Variables dynamically
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--primary', activeTheme.primary);
    root.style.setProperty('--primary-glow', activeTheme.primaryGlow);
    root.style.setProperty('--secondary', activeTheme.secondary);
    root.style.setProperty('--accent', activeTheme.accent);
    root.style.setProperty('--bg-overlay', activeTheme.bgOverlay);
    root.style.setProperty('--bg-gradient', activeTheme.bgCssGradient);
    localStorage.setItem('pomodoro-theme-prompt', activeTheme.interestPrompt);
  }, [activeTheme]);

  // Task State + Hover Pop-up & Copy State
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('pomodoro-tasks');
    return saved ? JSON.parse(saved) : [];
  });
  const [newTaskText, setNewTaskText] = useState('');
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [copiedTaskId, setCopiedTaskId] = useState<string | null>(null);

  const handleCopyTask = (e: React.MouseEvent, task: Task) => {
    e.stopPropagation();
    navigator.clipboard.writeText(task.text).then(() => {
      setCopiedTaskId(task.id);
      setTimeout(() => {
        setCopiedTaskId(prev => (prev === task.id ? null : prev));
      }, 1800);
    });
  };

  // Gamification & Power Level
  const [assistantName, setAssistantName] = useState(
    () => localStorage.getItem('assistantName') || userProfile?.nickname || 'XAKHUNDX'
  );
  const [isEditingName, setIsEditingName] = useState(false);
  const [aiPersonality, setAiPersonality] = useState(
    () => localStorage.getItem('aiPersonality') || 'Mentor'
  );

  const [powerLevel, setPowerLevel] = useState<number>(() => {
    const v2Saved = localStorage.getItem('pomodoro-power-v2');
    if (v2Saved !== null) {
      return parseInt(v2Saved, 10) || 0;
    }
    return APP_CONFIG.INITIAL_POWER_LEVEL;
  });

  // Achievement Queue & Unlocked Milestones
  const [unlockedAchievementIds, setUnlockedAchievementIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('pomodoro-unlocked-achievements');
    return saved ? JSON.parse(saved) : [];
  });
  const [achievementQueue, setAchievementQueue] = useState<AchievementMilestone[]>([]);
  const [currentToast, setCurrentToast] = useState<AchievementMilestone | null>(null);
  const [burstTrigger, setBurstTrigger] = useState(0);

  // Feedback & Google-Forms-Style Survey State
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);

  const [surveyRating, setSurveyRating] = useState(5);
  const [surveyFavTheme, setSurveyFavTheme] = useState('Dragon Ball Super');
  const [surveyThemeRequest, setSurveyThemeRequest] = useState('');
  const [surveyComments, setSurveyComments] = useState('');
  const [surveySubmitted, setSurveySubmitted] = useState(false);

  // Resolve current Persona object from activeTheme
  const currentPersona =
    activeTheme.personas.find(p => p.id === aiPersonality) || activeTheme.personas[0];

  // Sound Design Engine
  const playSound = (type: 'ding' | 'hum' | 'achievement' | 'over9000') => {
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = (window as any).__pomoAudioCtx || new AudioContextClass();
      (window as any).__pomoAudioCtx = ctx;
      if (ctx.state === 'suspended') { ctx.resume().catch(() => {}); }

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
  };

  // Persist core states
  useEffect(() => {
    localStorage.setItem('assistantName', assistantName);
    localStorage.setItem('aiPersonality', aiPersonality);
    localStorage.setItem('pomodoro-power-v2', powerLevel.toString());
  }, [assistantName, aiPersonality, powerLevel]);

  useEffect(() => {
    localStorage.setItem('pomodoro-tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('pomodoro-unlocked-achievements', JSON.stringify(unlockedAchievementIds));
  }, [unlockedAchievementIds]);

  // Check for newly unlocked Achievement Milestones whenever powerLevel rises
  useEffect(() => {
    if (powerLevel <= 0) return;
    const newlyUnlocked = activeTheme.milestones.filter(
      m => powerLevel >= m.threshold && !unlockedAchievementIds.includes(m.id)
    );
    if (newlyUnlocked.length > 0) {
      setUnlockedAchievementIds(prev => [...prev, ...newlyUnlocked.map(m => m.id)]);
      setAchievementQueue(prev => [...prev, ...newlyUnlocked]);
      setBurstTrigger(prev => prev + 1);

      const hasMajor = newlyUnlocked.some(m => m.threshold >= APP_CONFIG.OVER_9000_THRESHOLD);
      if (hasMajor) {
        playSound('over9000');
        appendAiChatMessage(
          currentPersona.over9000Quote(userProfile?.nickname || assistantName)
        );
      } else {
        playSound('achievement');
      }
    }
  }, [powerLevel, activeTheme]);

  // Process the Achievement Queue one toast at a time
  useEffect(() => {
    if (!currentToast && achievementQueue.length > 0) {
      const next = achievementQueue[0];
      setCurrentToast(next);
      setAchievementQueue(prev => prev.slice(1));
    }
  }, [currentToast, achievementQueue]);

  useEffect(() => {
    if (!currentToast) return;
    const duration = currentToast.isMajor ? 6500 : 4200;
    const timer = window.setTimeout(() => {
      setCurrentToast(null);
    }, duration);
    return () => clearTimeout(timer);
  }, [currentToast]);

  // Enhanced High-Accuracy Hybrid Voice Dictation (Web Speech API + Off-Thread Whisper Web Worker + Live Mic Meter)
  const [isListening, setIsListening] = useState(false);
  const [isTranscribingFallback, setIsTranscribingFallback] = useState(false);
  const [micLevel, setMicLevel] = useState<number>(0);
  const [audioInputDevices, setAudioInputDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedMicId, setSelectedMicId] = useState<string>(
    () => localStorage.getItem('pomodoro-mic-device-id') || ''
  );
  const [voiceStatusText, setVoiceStatusText] = useState<string>('');
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const recognitionRef = useRef<any>(null);
  const shouldListenRef = useRef<boolean>(false);
  const committedTextRef = useRef<string>('');
  const sessionTranscriptRef = useRef<string>('');
  const latestTaskTextRef = useRef<string>('');
  const taskInputRef = useRef<HTMLInputElement | null>(null);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Parallel Audio Capture & Off-Main-Thread Whisper Web Worker Refs
  const micStreamRef = useRef<MediaStream | null>(null);
  const micAudioCtxRef = useRef<AudioContext | null>(null);
  const micSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micGainRef = useRef<GainNode | null>(null);
  const captureSessionIdRef = useRef<number>(0);
  const pcmChunksRef = useRef<Float32Array[]>([]);
  const preRollChunksRef = useRef<Float32Array[]>([]);
  const hasActiveUtteranceRef = useRef<boolean>(false);
  const speechFrameCountRef = useRef<number>(0);
  const utteranceSamplesRef = useRef<number>(0);
  const noiseFloorRef = useRef<number>(0.008);
  const lastVoiceTimeRef = useRef<number>(0);
  const lastMeterUpdateRef = useRef<number>(0);
  const webSpeechGotResultRef = useRef<boolean>(false);
  const whisperWorkerRef = useRef<Worker | null>(null);
  const whisperModelReadyRef = useRef<boolean>(false);
  const nextWorkerJobIdRef = useRef<number>(1);
  const pendingWorkerJobsRef = useRef<number>(0);
  const pendingAutoAddRef = useRef<boolean>(false);

  // Keep latestTaskTextRef synced with newTaskText state
  useEffect(() => {
    latestTaskTextRef.current = newTaskText;
  }, [newTaskText]);

  const commitTaskByText = (rawText: string) => {
    const clean = rawText.trim();
    if (!clean) return;
    setTasks(prev => [...prev, { id: Date.now().toString(), text: clean, completed: false }]);
    setNewTaskText('');
    latestTaskTextRef.current = '';
    committedTextRef.current = '';
    sessionTranscriptRef.current = '';
  };

  const ensureWhisperWorker = () => {
    if (whisperWorkerRef.current) return whisperWorkerRef.current;

    try {
      const worker = new Worker(new URL('./workers/whisperWorker.ts', import.meta.url), {
        type: 'module',
      });

      worker.onmessage = (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || !msg.type) return;

        if (msg.type === 'status') {
          if (msg.status === 'ready') {
            whisperModelReadyRef.current = true;
            if (shouldListenRef.current && pendingWorkerJobsRef.current === 0) {
              setVoiceStatusText('🎙️ Listening... Speak your task now');
            }
          } else if (msg.status === 'loading') {
            whisperModelReadyRef.current = false;
            const pct = typeof msg.progress === 'number' && msg.progress > 0 ? ` (${msg.progress}%)` : '';
            if (pendingWorkerJobsRef.current > 0) {
              setVoiceStatusText(`🧠 Loading AI speech model${pct}...`);
            }
          } else if (msg.status === 'error') {
            if (pendingWorkerJobsRef.current > 0) {
              setVoiceError(`AI voice engine error: ${msg.message || 'Could not load model'}`);
            }
          }
          return;
        }

        if (msg.type === 'result') {
          pendingWorkerJobsRef.current = Math.max(0, pendingWorkerJobsRef.current - 1);
          const doneAll = pendingWorkerJobsRef.current === 0;
          if (doneAll) {
            setIsTranscribingFallback(false);
          }

          const rawText = typeof msg.text === 'string' ? msg.text.trim() : '';
          let finalFullText = latestTaskTextRef.current;

          if (rawText) {
            committedTextRef.current = `${committedTextRef.current}${rawText} `.replace(/\s+/g, ' ');
            const combined = committedTextRef.current.trim();
            finalFullText =
              combined.length > 0 ? combined.charAt(0).toUpperCase() + combined.slice(1) : '';
            setNewTaskText(finalFullText);
            latestTaskTextRef.current = finalFullText;
            setVoiceStatusText(`🎙️ Heard: "${rawText}"`);
          } else if (shouldListenRef.current && doneAll) {
            setVoiceStatusText('🎙️ Listening... Speak your task clearly');
          }

          if ((msg.autoAdd || pendingAutoAddRef.current) && doneAll) {
            pendingAutoAddRef.current = false;
            if (finalFullText.trim()) {
              commitTaskByText(finalFullText);
              setVoiceStatusText('');
            } else {
              setVoiceStatusText('');
              setVoiceError('No clear speech was detected. Try speaking closer to the selected mic.');
            }
          } else if (!shouldListenRef.current && doneAll) {
            setVoiceStatusText('');
            taskInputRef.current?.focus();
          }
          return;
        }

        if (msg.type === 'error') {
          pendingWorkerJobsRef.current = Math.max(0, pendingWorkerJobsRef.current - 1);
          const doneAll = pendingWorkerJobsRef.current === 0;
          if (doneAll) {
            setIsTranscribingFallback(false);
            setVoiceStatusText('');
          }
          console.warn('Whisper worker transcription error:', msg.message);
          setVoiceError(`Voice transcription failed: ${msg.message || 'Please try again.'}`);
          if ((msg.autoAdd || pendingAutoAddRef.current) && doneAll) {
            pendingAutoAddRef.current = false;
            if (latestTaskTextRef.current.trim()) {
              commitTaskByText(latestTaskTextRef.current);
            }
          }
        }
      };

      worker.onerror = (err) => {
        console.warn('Whisper Web Worker error:', err);
        pendingWorkerJobsRef.current = 0;
        setIsTranscribingFallback(false);
      };

      whisperWorkerRef.current = worker;
      return worker;
    } catch (err) {
      console.warn('Could not start Whisper Web Worker:', err);
      return null;
    }
  };

  // Cleanup audio capture, speech recognition, and worker on unmount
  useEffect(() => {
    return () => {
      shouldListenRef.current = false;
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach(t => t.stop());
      }
      if (micAudioCtxRef.current) {
        micAudioCtxRef.current.close().catch(() => {});
      }
      if (whisperWorkerRef.current) {
        whisperWorkerRef.current.terminate();
        whisperWorkerRef.current = null;
      }
    };
  }, []);

  const resampleTo16kHz = (samples: Float32Array, inputRate: number): Float32Array => {
    if (!inputRate || inputRate === 16000) return samples;
    const ratio = inputRate / 16000;
    const outLength = Math.round(samples.length / ratio);
    const result = new Float32Array(outLength);
    for (let i = 0; i < outLength; i++) {
      const pos = i * ratio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = samples[idx] || 0;
      const s1 = samples[Math.min(idx + 1, samples.length - 1)] || 0;
      result[i] = s0 + frac * (s1 - s0);
    }
    return result;
  };

  const dispatchAudioToWhisperWorker = (
    chunks: Float32Array[],
    sampleRate: number,
    autoAdd = false
  ): boolean => {
    if (!chunks.length) return false;
    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    if (totalLen < sampleRate * 0.2) return false;

    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const resampled = resampleTo16kHz(merged, sampleRate);

    // Peak-normalize audio so quiet Windows microphones still transcribe accurately
    let maxAbs = 0;
    for (let i = 0; i < resampled.length; i++) {
      const a = Math.abs(resampled[i]);
      if (a > maxAbs) maxAbs = a;
    }
    if (maxAbs < 0.0015) return false;
    if (maxAbs < 0.78) {
      const gain = 0.85 / maxAbs;
      for (let i = 0; i < resampled.length; i++) {
        resampled[i] *= gain;
      }
    }

    const worker = ensureWhisperWorker();
    if (!worker) return false;

    const jobId = nextWorkerJobIdRef.current++;
    pendingWorkerJobsRef.current += 1;
    setIsTranscribingFallback(true);
    setVoiceStatusText(
      whisperModelReadyRef.current
        ? autoAdd
          ? '🧠 Transcribing & adding task...'
          : '🧠 Transcribing your voice...'
        : '🧠 Loading AI voice engine (1st time ~3s)...'
    );

    // Zero-copy transfer of Float32Array buffer off main thread (0ms UI freeze!)
    worker.postMessage(
      { type: 'transcribe', id: jobId, audio: resampled, autoAdd },
      [resampled.buffer]
    );
    return true;
  };

  const cleanupAudioCapture = () => {
    captureSessionIdRef.current += 1;
    if (micProcessorRef.current) {
      micProcessorRef.current.onaudioprocess = null;
      try {
        micProcessorRef.current.disconnect();
      } catch {
        // Ignore
      }
      micProcessorRef.current = null;
    }
    if (micSourceRef.current) {
      try {
        micSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      micSourceRef.current = null;
    }
    if (micGainRef.current) {
      try {
        micGainRef.current.disconnect();
      } catch {
        // Ignore
      }
      micGainRef.current = null;
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach(t => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      micStreamRef.current = null;
    }
    if (micAudioCtxRef.current) {
      try {
        micAudioCtxRef.current.close().catch(() => {});
      } catch {
        // Ignore
      }
      micAudioCtxRef.current = null;
    }
    setMicLevel(0);
  };

  const cleanupRecognitionInstance = (method: 'stop' | 'abort' = 'abort') => {
    if (recognitionRef.current) {
      const old = recognitionRef.current;
      old.onstart = null;
      old.onresult = null;
      old.onerror = null;
      old.onend = null;
      try {
        old[method]();
      } catch {
        // Ignore if recognition has already stopped
      }
      recognitionRef.current = null;
    }
  };

  const stopListening = (flushPendingAudio = true, autoAddTask = false) => {
    shouldListenRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    // Commit any active Web Speech interim result before aborting
    if (sessionTranscriptRef.current) {
      committedTextRef.current = `${committedTextRef.current}${sessionTranscriptRef.current} `.replace(
        /\s+/g,
        ' '
      );
      sessionTranscriptRef.current = '';
    }

    const pendingChunks = [...pcmChunksRef.current];
    const sr = micAudioCtxRef.current?.sampleRate || 16000;
    const webSpeechHandledIt = webSpeechGotResultRef.current;

    pcmChunksRef.current = [];
    preRollChunksRef.current = [];
    hasActiveUtteranceRef.current = false;
    speechFrameCountRef.current = 0;
    utteranceSamplesRef.current = 0;

    setIsListening(false);
    // Abort immediately so Edge releases OS Speech Recognition before next note
    cleanupRecognitionInstance('abort');
    cleanupAudioCapture();

    if (autoAddTask) {
      pendingAutoAddRef.current = true;
    }

    // Always attempt transcription on Stop / Add Task whenever audio chunks were recorded (no VAD drop!)
    let dispatchedToWorker = false;
    if (flushPendingAudio && !webSpeechHandledIt && pendingChunks.length > 0) {
      dispatchedToWorker = dispatchAudioToWhisperWorker(pendingChunks, sr, autoAddTask);
    }

    if (!dispatchedToWorker && pendingWorkerJobsRef.current === 0) {
      pendingAutoAddRef.current = false;
      setVoiceStatusText('');
      if (autoAddTask) {
        if (latestTaskTextRef.current.trim()) {
          commitTaskByText(latestTaskTextRef.current);
        }
      } else {
        taskInputRef.current?.focus();
      }
    } else if (autoAddTask && pendingWorkerJobsRef.current > 0) {
      setVoiceStatusText('🧠 Finishing transcription & adding task...');
    }
  };

  const startAudioCapture = async (overrideMicId?: string) => {
    cleanupAudioCapture();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;

    const mySessionId = captureSessionIdRef.current;
    const targetId = overrideMicId !== undefined ? overrideMicId : selectedMicId;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: targetId
          ? {
              deviceId: { exact: targetId },
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          : {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
      });
    } catch {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        console.warn('Microphone getUserMedia failed:', err);
        stopListening(false, false);
        setVoiceError(
          'Microphone permission denied or no mic available. Please allow microphone access in your browser address bar.'
        );
        return;
      }
    }

    // Abort cleanly if user stopped or switched mic while getUserMedia was pending
    if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }

    micStreamRef.current = stream;

    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter(d => d.kind === 'audioinput');
      setAudioInputDevices(mics);
      const activeTrackDeviceId = stream.getAudioTracks()[0]?.getSettings?.()?.deviceId;
      if (activeTrackDeviceId && !targetId) {
        setSelectedMicId(activeTrackDeviceId);
      }
    } catch {
      // Ignore device enumeration errors
    }

    if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) {
      return;
    }

    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;
      let audioCtx: AudioContext;
      try {
        audioCtx = new AudioCtxClass({ sampleRate: 16000 });
      } catch {
        audioCtx = new AudioCtxClass();
      }
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) {
        audioCtx.close().catch(() => {});
        return;
      }

      micAudioCtxRef.current = audioCtx;
      noiseFloorRef.current = 0.008;
      pcmChunksRef.current = [];
      preRollChunksRef.current = [];
      hasActiveUtteranceRef.current = false;
      speechFrameCountRef.current = 0;
      utteranceSamplesRef.current = 0;

      // Retain ALL nodes in refs so Chromium/Edge V8 GC never kills the audio graph
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      micSourceRef.current = source;
      micProcessorRef.current = processor;
      micGainRef.current = silentGain;

      const maxBufferSamples = audioCtx.sampleRate * 22;

      processor.onaudioprocess = (e: AudioProcessingEvent) => {
        if (!shouldListenRef.current || captureSessionIdRef.current !== mySessionId) return;
        const input = e.inputBuffer.getChannelData(0);
        const frame = new Float32Array(input.length);
        frame.set(input);

        let sumSq = 0;
        for (let i = 0; i < frame.length; i++) {
          sumSq += frame[i] * frame[i];
        }
        const rms = Math.sqrt(sumSq / frame.length);

        // Throttle React meter updates to ~11fps for silky-smooth UI
        const now = Date.now();
        if (now - lastMeterUpdateRef.current > 90) {
          lastMeterUpdateRef.current = now;
          const level = Math.min(
            100,
            Math.round(Math.pow(Math.max(0, rms - 0.0012) / 0.09, 0.55) * 100)
          );
          setMicLevel(level);
        }

        // Continuously capture EVERY audio frame into rolling buffer so no words are ever dropped by VAD!
        pcmChunksRef.current.push(frame);
        utteranceSamplesRef.current += frame.length;
        while (utteranceSamplesRef.current > maxBufferSamples && pcmChunksRef.current.length > 1) {
          const dropped = pcmChunksRef.current.shift()!;
          utteranceSamplesRef.current -= dropped.length;
        }

        // Gentle speech/pause detector for live auto-flush between sentences
        const isVoiceActive = rms > 0.012;
        if (isVoiceActive) {
          if (!hasActiveUtteranceRef.current) {
            hasActiveUtteranceRef.current = true;
            speechFrameCountRef.current = 0;
          }
          speechFrameCountRef.current += 1;
          lastVoiceTimeRef.current = now;

          if (
            !webSpeechGotResultRef.current &&
            speechFrameCountRef.current === 1 &&
            pendingWorkerJobsRef.current === 0
          ) {
            setVoiceStatusText('🎙️ Hearing your voice... (Click ✓ Add Task when done)');
          }
        } else if (hasActiveUtteranceRef.current) {
          const silenceMs = now - lastVoiceTimeRef.current;
          if (silenceMs > 1100 && speechFrameCountRef.current >= 2) {
            const chunksToProcess = [...pcmChunksRef.current];
            pcmChunksRef.current = [];
            hasActiveUtteranceRef.current = false;
            speechFrameCountRef.current = 0;
            utteranceSamplesRef.current = 0;

            if (!webSpeechGotResultRef.current) {
              dispatchAudioToWhisperWorker(chunksToProcess, audioCtx.sampleRate, false);
            }
            webSpeechGotResultRef.current = false;
          }
        }
      };
    } catch (err) {
      console.warn('Audio processor setup failed:', err);
    }
  };

  const startRecognitionInstance = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return;
    }

    cleanupRecognitionInstance('abort');

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!shouldListenRef.current) {
        cleanupRecognitionInstance('abort');
        return;
      }
      setIsListening(true);
      setVoiceError(null);
    };

    recognition.onresult = (event: any) => {
      if (!shouldListenRef.current) return;

      let transcript = '';
      for (let i = 0; i < event.results.length; i++) {
        const item = event.results[i];
        if (item && item[0] && typeof item[0].transcript === 'string') {
          transcript += `${item[0].transcript} `;
        }
      }

      const cleanSession = transcript.replace(/\s+/g, ' ').trim();
      if (!cleanSession) return;

      // Native Web Speech succeeded: discard pending Whisper buffer for this utterance to avoid duplicates
      webSpeechGotResultRef.current = true;
      pcmChunksRef.current = [];
      hasActiveUtteranceRef.current = false;
      speechFrameCountRef.current = 0;
      utteranceSamplesRef.current = 0;

      sessionTranscriptRef.current = cleanSession;
      const combined = `${committedTextRef.current}${cleanSession}`.replace(/\s+/g, ' ').trim();
      const formatted =
        combined.length > 0 ? combined.charAt(0).toUpperCase() + combined.slice(1) : '';
      setNewTaskText(formatted);
      latestTaskTextRef.current = formatted;
      setVoiceStatusText(`🎙️ Heard: "${cleanSession}"`);
    };

    recognition.onerror = (event: any) => {
      const errCode = event?.error;
      console.warn('Web Speech notice (off-thread Whisper worker active):', errCode);
      if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
        if (!micStreamRef.current) {
          stopListening(false, false);
          setVoiceError(
            'Microphone permission denied. Please allow microphone access in your browser address bar.'
          );
        }
      }
    };

    recognition.onend = () => {
      if (sessionTranscriptRef.current) {
        committedTextRef.current = `${committedTextRef.current}${sessionTranscriptRef.current} `.replace(
          /\s+/g,
          ' '
        );
        sessionTranscriptRef.current = '';
      }
    };

    try {
      recognition.start();
    } catch {
      // Off-thread Whisper worker via startAudioCapture handles transcription seamlessly
    }
  };

  const handleMicDeviceChange = (newDeviceId: string) => {
    setSelectedMicId(newDeviceId);
    localStorage.setItem('pomodoro-mic-device-id', newDeviceId);
    if (shouldListenRef.current) {
      webSpeechGotResultRef.current = false;
      setVoiceStatusText('🎙️ Switched microphone — speak your task now');
      void startAudioCapture(newDeviceId);
    }
  };

  const toggleListening = () => {
    if (isListening || shouldListenRef.current) {
      stopListening(true, false);
      return;
    }

    setVoiceError(null);
    pendingAutoAddRef.current = false;
    committedTextRef.current = latestTaskTextRef.current.trim()
      ? `${latestTaskTextRef.current.trim()} `
      : '';
    sessionTranscriptRef.current = '';
    pcmChunksRef.current = [];
    preRollChunksRef.current = [];
    hasActiveUtteranceRef.current = false;
    speechFrameCountRef.current = 0;
    utteranceSamplesRef.current = 0;
    webSpeechGotResultRef.current = false;
    shouldListenRef.current = true;
    setIsListening(true);
    setVoiceStatusText('🎙️ Listening... Speak your task now');
    taskInputRef.current?.focus();

    // Preload off-main-thread Whisper worker immediately (zero UI blocking)
    const worker = ensureWhisperWorker();
    worker?.postMessage({ type: 'preload' });

    void startAudioCapture();
    // Skip OS Web Speech when user explicitly picked a custom input mic (Web Speech ignores selectedMicId)
    if (!selectedMicId) {
      startRecognitionInstance();
    }
  };

  // Timer State (with explicit Minutes & Seconds support!)
  const [workDuration, setWorkDuration] = useState(() =>
    parseInt(localStorage.getItem('pomodoro-work-time') || '25', 10)
  );
  const [workSecondsExtra, setWorkSecondsExtra] = useState(() =>
    parseInt(localStorage.getItem('pomodoro-work-secs') || '0', 10)
  );
  const [breakDuration, setBreakDuration] = useState(() =>
    parseInt(localStorage.getItem('pomodoro-break-time') || '5', 10)
  );
  const [timeLeft, setTimeLeft] = useState(workDuration * 60 + workSecondsExtra);
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setMode] = useState<'Work' | 'Break'>('Work');
  const [isEditingTimer, setIsEditingTimer] = useState(false);
  const [editMinsInput, setEditMinsInput] = useState('25');
  const [editSecsInput, setEditSecsInput] = useState('0');

  // Panel Collapse & Expandable Wide Task Bar State
  const [isLeftOpen, setIsLeftOpen] = useState(true);
  const [isRightOpen, setIsRightOpen] = useState(true);
  const [isTasksExpanded, setIsTasksExpanded] = useState(false);

  const toggleTasksExpanded = () => {
    setIsTasksExpanded(prev => {
      const next = !prev;
      setHoveredTaskId(null);
      if (next) {
        setIsRightOpen(true);
      }
      return next;
    });
  };

  // Multi-Turn AI Coach Conversation State
  const formatChatTime = () =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  const createInitialGreetingTurn = (personaObj = currentPersona): ChatTurn => ({
    id: `greet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    sender: 'ai',
    author: personaObj.characterName,
    text: buildDynamicPersonaGreeting(
      personaObj,
      userProfile?.nickname || assistantName,
      tasks.filter(t => !t.completed).length,
      focusMetrics.streak
    ),
    timestamp: formatChatTime(),
  });

  const [chatHistory, setChatHistory] = useState<ChatTurn[]>(() => [
    createInitialGreetingTurn(),
  ]);
  const [userInput, setUserInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const appendAiChatMessage = (text: string, authorName = currentPersona.characterName) => {
    setChatHistory(prev => [
      ...prev.slice(-24),
      {
        id: `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sender: 'ai',
        author: authorName,
        text,
        timestamp: formatChatTime(),
      },
    ]);
  };

  // Refresh greeting cleanly when switching world or AI persona
  const prevPersonaKeyRef = useRef<string>(`${activeTheme.id}:${aiPersonality}`);
  useEffect(() => {
    const nextKey = `${activeTheme.id}:${aiPersonality}`;
    if (prevPersonaKeyRef.current !== nextKey) {
      prevPersonaKeyRef.current = nextKey;
      setChatHistory([createInitialGreetingTurn(currentPersona)]);
    }
  }, [activeTheme.id, aiPersonality]);

  // Smoothly auto-scroll chat box to the latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: a11yReduceMotion ? 'auto' : 'smooth', block: 'end' });
  }, [chatHistory, isTyping]);

  // Dynamic Browser Tab Title
  useEffect(() => {
    const mins = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const secs = (timeLeft % 60).toString().padStart(2, '0');
    document.title = isRunning
      ? `(${mins}:${secs}) ${mode} - ${activeTheme.name}`
      : `Focus Arena by ${APP_CONFIG.OWNER_NAME}`;
  }, [timeLeft, isRunning, mode, activeTheme.name]);

  useEffect(() => {
    localStorage.setItem('pomodoro-work-time', workDuration.toString());
    localStorage.setItem('pomodoro-work-secs', workSecondsExtra.toString());
    localStorage.setItem('pomodoro-break-time', breakDuration.toString());
  }, [workDuration, workSecondsExtra, breakDuration]);

  const handleTimerClick = () => {
    if (isRunning) return;
    setIsEditingTimer(true);
    setEditMinsInput(Math.floor(timeLeft / 60).toString());
    setEditSecsInput((timeLeft % 60).toString());
  };

  const handleTimerSubmit = () => {
    setIsEditingTimer(false);
    const parsedMins = Math.max(0, parseInt(editMinsInput, 10) || 0);
    const parsedSecs = Math.max(0, Math.min(59, parseInt(editSecsInput, 10) || 0));
    const totalSecs = Math.max(1, parsedMins * 60 + parsedSecs);
    setTimeLeft(totalSecs);
    if (mode === 'Work') {
      setWorkDuration(Math.floor(totalSecs / 60));
      setWorkSecondsExtra(totalSecs % 60);
    } else {
      setBreakDuration(Math.max(1, Math.floor(totalSecs / 60)));
    }
  };

  const handleQuickTimerSet = (mins: number, secs: number) => {
    setIsRunning(false);
    setIsEditingTimer(false);
    const total = Math.max(1, mins * 60 + secs);
    setTimeLeft(total);
    if (mode === 'Work') {
      setWorkDuration(mins);
      setWorkSecondsExtra(secs);
    }
  };

  const handleWorkMinChange = (val: number) => {
    const cleanMin = Math.max(0, val);
    setWorkDuration(cleanMin);
    if (!isRunning && mode === 'Work') {
      setTimeLeft(Math.max(1, cleanMin * 60 + workSecondsExtra));
    }
  };

  const handleWorkSecChange = (val: number) => {
    const cleanSec = Math.max(0, Math.min(59, val));
    setWorkSecondsExtra(cleanSec);
    if (!isRunning && mode === 'Work') {
      setTimeLeft(Math.max(1, workDuration * 60 + cleanSec));
    }
  };

  const handleBreakChange = (val: number) => {
    if (val < 1) val = 1;
    setBreakDuration(val);
    if (!isRunning && mode === 'Break') setTimeLeft(val * 60);
  };

  // Drift-Free Timestamp Timer (accurate even when iPhone/Android locks screen or desktop tab sleeps!)
  const targetEndTimeRef = useRef<number | null>(null);

  const handleApplyPomodoroPreset = (wMins: number, bMins: number) => {
    targetEndTimeRef.current = null;
    setIsRunning(false);
    setIsEditingTimer(false);
    setWorkDuration(wMins);
    setWorkSecondsExtra(0);
    setBreakDuration(bMins);
    setMode('Work');
    setTimeLeft(wMins * 60);
  };

  useEffect(() => {
    if (!isRunning) {
      targetEndTimeRef.current = null;
      return;
    }

    if (targetEndTimeRef.current === null && timeLeft > 0) {
      targetEndTimeRef.current = Date.now() + timeLeft * 1000;
    }

    const syncRemaining = () => {
      if (targetEndTimeRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((targetEndTimeRef.current - Date.now()) / 1000));
      setTimeLeft(prev => (prev !== remaining ? remaining : prev));
    };

    const interval = window.setInterval(syncRemaining, 250);
    const onVisChange = () => {
      if (document.visibilityState === 'visible') syncRemaining();
    };
    document.addEventListener('visibilitychange', onVisChange);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisChange);
    };
  }, [isRunning]);

  // Session Completion Handler (Rewards, Streak Logging, Browser Notification & Auto-Next)
  useEffect(() => {
    if (timeLeft !== 0 || !isRunning) return;

    targetEndTimeRef.current = null;
    playSound('achievement');

    if (sessionReminderText.trim()) {
      setReminderAlertBanner(sessionReminderText.trim());
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(
        mode === 'Work' ? '⚡ Focus Session Complete!' : '⏱️ Break Over — Back to Focus!',
        {
          body: sessionReminderText.trim() || `Nice work, ${userProfile?.nickname || assistantName}!`,
        }
      );
    }

    if (mode === 'Work') {
      const completedMins = Math.max(1, Math.round((workDuration * 60 + workSecondsExtra) / 60));
      logFocusActivity(completedMins, 1, 0);
      trackAnonymousEvent('pomodoro_completed', { minutes: completedMins, theme: activeTheme.id });

      const nextPower = powerLevel + APP_CONFIG.POWER_PER_POMODORO;
      setPowerLevel(nextPower);
      handleAIInteraction(
        `The Work session has elapsed! What should I prioritize next?`,
        nextPower
      );
      const nextSecs = breakDuration * 60;
      setMode('Break');
      setTimeLeft(nextSecs);
      if (autoStartNext) {
        targetEndTimeRef.current = Date.now() + nextSecs * 1000;
      } else {
        setIsRunning(false);
      }
    } else {
      handleAIInteraction(`Break is over! Ready to jump back into Work mode.`);
      const nextSecs = Math.max(1, workDuration * 60 + workSecondsExtra);
      setMode('Work');
      setTimeLeft(nextSecs);
      if (autoStartNext) {
        targetEndTimeRef.current = Date.now() + nextSecs * 1000;
      } else {
        setIsRunning(false);
      }
    }
  }, [
    timeLeft,
    isRunning,
    mode,
    workDuration,
    workSecondsExtra,
    breakDuration,
    powerLevel,
    sessionReminderText,
    autoStartNext,
  ]);

  const toggleTimer = () => {
    if (!isRunning) {
      playSound('hum');
      targetEndTimeRef.current = Date.now() + timeLeft * 1000;
      if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
      setIsRunning(true);
    } else {
      targetEndTimeRef.current = null;
      setIsRunning(false);
    }
  };

  const switchMode = (newMode: 'Work' | 'Break') => {
    targetEndTimeRef.current = null;
    setIsRunning(false);
    setMode(newMode);
    setTimeLeft(
      newMode === 'Work'
        ? Math.max(1, workDuration * 60 + workSecondsExtra)
        : breakDuration * 60
    );
  };

  // Task Handlers
  const addTask = () => {
    const clean = latestTaskTextRef.current.trim() || newTaskText.trim();
    if (!clean) return;
    if (isListening || shouldListenRef.current) {
      stopListening(false, false);
    }
    commitTaskByText(clean);
  };

  const toggleTask = (id: string, text: string, completed: boolean) => {
    const nextCompleted = !completed;
    const updatedTasks = tasks.map(t => (t.id === id ? { ...t, completed: nextCompleted } : t));
    setTasks(updatedTasks);

    if (nextCompleted) {
      playSound('ding');
      logFocusActivity(0, 0, 1);
      const nextPower = powerLevel + APP_CONFIG.POWER_PER_TASK;
      setPowerLevel(nextPower);
      setBurstTrigger(prev => prev + 1);
      if (nextPower < APP_CONFIG.OVER_9000_THRESHOLD || powerLevel >= APP_CONFIG.OVER_9000_THRESHOLD) {
        handleAIInteraction(
          `Task status update: Just completed "${text}".`,
          nextPower,
          updatedTasks
        );
      }
    } else {
      setPowerLevel(prev => Math.max(0, prev - APP_CONFIG.POWER_PER_TASK));
    }
  };

  const updateTaskText = (id: string, newText: string) => {
    setTasks(tasks.map(t => (t.id === id ? { ...t, text: newText } : t)));
  };

  const deleteTask = (id: string) => {
    setTasks(tasks.filter(t => t.id !== id));
  };

  const handleClearAllTasks = () => {
    if (tasks.length === 0) return;
    setTasks([]);
    appendAiChatMessage(
      `Task list cleared clean, ${userProfile?.nickname || assistantName}! Ready for a fresh batch of objectives.`
    );
  };

  const handleResetPowerLevel = () => {
    setPowerLevel(0);
    setUnlockedAchievementIds([]);
    setAchievementQueue([]);
    setCurrentToast(null);
    appendAiChatMessage(
      `${activeTheme.powerLabel} reset to 0! Complete tasks (+1,000 each) to climb back to 9,000!`
    );
  };

  // Drag and Drop Reordering
  const [draggedTaskIndex, setDraggedTaskIndex] = useState<number | null>(null);
  const handleDragStart = (index: number) => setDraggedTaskIndex(index);
  const handleDragOver = (e: React.DragEvent) => e.preventDefault();
  const handleDragOverContainer = (e: React.DragEvent<HTMLUListElement>) => {
    e.preventDefault();
    const container = e.currentTarget;
    const rect = container.getBoundingClientRect();
    const y = e.clientY - rect.top;
    if (y < 40) container.scrollTop -= 10;
    else if (y > rect.height - 40) container.scrollTop += 10;
  };

  const handleDrop = (index: number) => {
    if (draggedTaskIndex === null || draggedTaskIndex === index) return;
    const newTasks = [...tasks];
    const [movedTask] = newTasks.splice(draggedTaskIndex, 1);
    newTasks.splice(index, 0, movedTask);
    setTasks(newTasks);
    setDraggedTaskIndex(null);
  };

  // AI Interaction Handler (Multi-Turn Chat Memory + In-Character Coaching)
  const handleAIInteraction = async (
    prompt: string,
    overridePower?: number,
    overrideTasks?: Task[],
    showUserBubble = false
  ) => {
    const clean = prompt.trim();
    if (!clean) return;

    const nextHistory = showUserBubble
      ? [
          ...chatHistory.slice(-23),
          {
            id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            sender: 'user' as const,
            author: userProfile?.nickname || assistantName,
            text: clean,
            timestamp: formatChatTime(),
          },
        ]
      : chatHistory;

    if (showUserBubble) {
      setChatHistory(nextHistory);
    }

    setIsTyping(true);
    const response = await askGemini(
      clean,
      overrideTasks || tasks,
      { mode, timeLeft },
      currentPersona,
      userProfile?.nickname || assistantName,
      overridePower ?? powerLevel,
      nextHistory
    );
    appendAiChatMessage(response);
    setIsTyping(false);
  };

  const handleChatSubmit = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && userInput.trim()) {
      const msg = userInput.trim();
      setUserInput('');
      void handleAIInteraction(msg, undefined, undefined, true);
    }
  };

  // Pre-Built 4K World Synthesis Pipeline (Free Tier = Dragon Ball + 1 Free Bonus Paid World; Pro = All 14+ Worlds)
  const triggerThemeGenerationWithLoading = (
    promptValue: string,
    overrideGmail?: string,
    overrideBonusId?: string | null
  ) => {
    const clean = promptValue.trim() || 'Dragon Ball';
    setThemePromptInput(clean);
    const resolved = resolveThemeFromPrompt(clean);
    const unlocked = isThemeUnlockedForUser(resolved.id, overrideGmail, overrideBonusId);

    setLockedThemeAttempt(null);
    setIsGeneratingTheme(true);
    setThemeGenProgress(18);
    setThemeGenStage(`Analyzing universe lore & characters for "${clean}"...`);

    setTimeout(() => {
      setThemeGenProgress(54);
      setThemeGenStage(`Synthesizing 4K Widescreen Environment (${resolved.name})...`);
    }, 380);

    setTimeout(() => {
      setThemeGenProgress(86);
      setThemeGenStage(
        `Rendering 3D Orb Personas (${resolved.personas.map(p => p.characterName).join(', ')})...`
      );

      setTimeout(() => {
        setThemeGenProgress(100);
        setActiveTheme(resolved);
        setAiPersonality(resolved.personas[0]?.id || 'Mentor');
        if (userProfile) {
          const updated = {
            ...userProfile,
            interestPrompt: clean,
            lastActive: new Date().toISOString(),
          };
          setUserProfile(updated);
          localStorage.setItem('pomodoro-user-profile', JSON.stringify(updated));
        }
        setIsGeneratingTheme(false);
        trackAnonymousEvent('theme_activated', { theme: resolved.id, unlocked });

        if (!unlocked) {
          setLockedThemeAttempt(resolved);
          setWelcomeThemeBanner(
            `✨ Live Preview: ${resolved.name}! Upgrade to Pro (${APP_CONFIG.PRO_PRICE_DISPLAY}) to unlock all 14+ worlds.`
          );
          setTimeout(() => setShowProModal(true), 2800);
        } else {
          setLockedThemeAttempt(null);
          setWelcomeThemeBanner(`✨ Welcome to your 4K World: ${resolved.name}!`);
        }
        playSound('achievement');
        setTimeout(() => setWelcomeThemeBanner(null), 5500);
      }, 420);
    }, 760);
  };

  // Claim 1 Free Additional Paid World permanently for new users
  const handleClaimBonusWorld = (themeId: string) => {
    if (claimedBonusThemeId || themeId === 'dragonball') return;
    const chosen = PRESET_THEMES[themeId];
    if (!chosen) return;
    setClaimedBonusThemeId(themeId);
    localStorage.setItem('pomodoro-bonus-theme-id', themeId);
    if (userProfile) {
      const updated = { ...userProfile, claimedBonusThemeId: themeId };
      setUserProfile(updated);
      localStorage.setItem('pomodoro-user-profile', JSON.stringify(updated));
    }
    trackAnonymousEvent('bonus_world_claimed', { bonus_theme: themeId }, webhookUrl);
    triggerThemeGenerationWithLoading(chosen.interestPrompt, undefined, themeId);
  };

  // Apply a synced snapshot (from Supabase Cloud OR Instant Transfer Link/Code)
  const applySyncedSnapshot = (snap: CloudSyncSnapshot, bannerLabel = '☁️ Progress synced across devices!') => {
    if (Array.isArray(snap.tasks)) {
      setTasks(snap.tasks);
      localStorage.setItem('pomodoro-tasks', JSON.stringify(snap.tasks));
    }
    if (typeof snap.powerLevel === 'number') {
      setPowerLevel(snap.powerLevel);
      localStorage.setItem('pomodoro-power-v2', String(snap.powerLevel));
    }
    if (Array.isArray(snap.focusHistory)) {
      setFocusHistory(snap.focusHistory);
      localStorage.setItem('pomodoro-focus-history', JSON.stringify(snap.focusHistory));
    }
    if (Array.isArray(snap.unlockedAchievementIds)) {
      setUnlockedAchievementIds(snap.unlockedAchievementIds);
      localStorage.setItem('pomodoro-unlocked-achievements', JSON.stringify(snap.unlockedAchievementIds));
    }
    if (snap.claimedBonusThemeId) {
      setClaimedBonusThemeId(snap.claimedBonusThemeId);
      localStorage.setItem('pomodoro-bonus-theme-id', snap.claimedBonusThemeId);
    }
    if (snap.activeThemeId && PRESET_THEMES[snap.activeThemeId]) {
      setActiveTheme(PRESET_THEMES[snap.activeThemeId]);
      setAiPersonality(PRESET_THEMES[snap.activeThemeId].personas[0]?.id || 'Mentor');
    }
    if (typeof snap.workDuration === 'number' && snap.workDuration >= 1) {
      setWorkDuration(snap.workDuration);
    }
    if (typeof snap.breakDuration === 'number' && snap.breakDuration >= 1) {
      setBreakDuration(snap.breakDuration);
    }
    if (snap.username) {
      setAssistantName(snap.username.toUpperCase());
    }
    setWelcomeThemeBanner(bannerLabel);
    setTimeout(() => setWelcomeThemeBanner(null), 4500);
  };

  const buildCurrentSyncSnapshot = (): CloudSyncSnapshot => ({
    username: userProfile?.nickname || assistantName,
    tasks,
    powerLevel,
    focusHistory,
    unlockedAchievementIds,
    claimedBonusThemeId,
    activeThemeId: activeTheme.id,
    workDuration,
    breakDuration,
    updatedAt: new Date().toISOString(),
  });

  // Auto-import Instant Cross-Device Sync Link (?sync=FA1-...) on page load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const syncParam = params.get('sync');
    if (syncParam) {
      const decoded = decodePortableSyncCode(syncParam);
      if (decoded) {
        applySyncedSnapshot(decoded, `☁️ Synced ${decoded.tasks.length} tasks & streak from your other device!`);
        if (!userProfile && decoded.username) {
          const importedProfile: UserProfile = {
            nickname: decoded.username,
            gmail: '',
            visitorId,
            isGuest: true,
            claimedBonusThemeId: decoded.claimedBonusThemeId,
            interestPrompt: PRESET_THEMES[decoded.activeThemeId]?.interestPrompt || 'Dragon Ball',
            joinedAt: new Date().toISOString(),
            lastActive: new Date().toISOString(),
          };
          setUserProfile(importedProfile);
          localStorage.setItem('pomodoro-user-profile', JSON.stringify(importedProfile));
          setShowOnboardingModal(false);
        }
      }
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []);

  // Real-Time Accurate Active Users Heartbeat (Username-Only — NEVER shows stale offline emails!)
  useEffect(() => {
    const myUsername = userProfile?.nickname || assistantName || 'FocusWarrior';

    const updatePresence = async () => {
      if (isCloudSyncConfigured()) {
        await sendPresenceHeartbeat({
          visitorId,
          username: myUsername,
          activeTheme: activeTheme.badge || activeTheme.name,
          isFocusing: isRunning && mode === 'Work',
        });
        const live = await fetchRealTimeOnlineUsers();
        if (live && live.length > 0) {
          setLiveOnlineUsers(live);
          return;
        }
      }

      // Accurate local fallback: ONLY this live active session is online (never stale localStorage accounts!)
      setLiveOnlineUsers([
        {
          visitorId,
          username: myUsername,
          activeTheme: activeTheme.badge || activeTheme.name,
          isFocusing: isRunning && mode === 'Work',
          lastSeenAt: new Date().toISOString(),
        },
      ]);
    };

    void updatePresence();
    const timer = window.setInterval(updatePresence, 35_000);
    const onUnload = () => {
      void removePresenceHeartbeat(visitorId);
    };
    window.addEventListener('beforeunload', onUnload);

    return () => {
      clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [visitorId, userProfile?.nickname, assistantName, activeTheme.id, isRunning, mode, supabaseUrlInput, supabaseAnonInput]);

  // Auto Cross-Device Cloud Push (debounced 1.2s whenever tasks, streaks, achievements, or power change)
  const cloudSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!accountSyncKey || !isCloudSyncConfigured()) return;
    if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);

    setCloudSyncStatus('syncing');
    cloudSyncTimerRef.current = setTimeout(async () => {
      const ok = await pushCloudProfileSnapshot(accountSyncKey, buildCurrentSyncSnapshot());
      setCloudSyncStatus(ok ? 'synced' : 'error');
    }, 1200);

    return () => {
      if (cloudSyncTimerRef.current) clearTimeout(cloudSyncTimerRef.current);
    };
  }, [
    accountSyncKey,
    tasks,
    powerLevel,
    focusHistory,
    unlockedAchievementIds,
    claimedBonusThemeId,
    activeTheme.id,
    workDuration,
    breakDuration,
    supabaseUrlInput,
    supabaseAnonInput,
  ]);

  // Pull existing cloud snapshot on startup if user has a Username + PIN Sync Key
  useEffect(() => {
    if (!accountSyncKey || !isCloudSyncConfigured()) return;
    let cancelled = false;
    pullCloudProfileSnapshot(accountSyncKey).then(cloud => {
      if (cancelled || !cloud) return;
      // Restore cloud state if cloud has tasks/progress or newer timestamp
      if (cloud.tasks.length > 0 || cloud.powerLevel > powerLevel || cloud.focusHistory.length > focusHistory.length) {
        applySyncedSnapshot(cloud, `☁️ Synced your progress (${cloud.username}) from the cloud!`);
      }
      setCloudSyncStatus('synced');
    });
    return () => {
      cancelled = true;
    };
  }, [accountSyncKey, supabaseUrlInput, supabaseAnonInput]);

  // Onboarding Handler: Username-Only (NO Email Required!) + Optional 4-Digit Sync PIN + 1 Free Bonus Paid World
  const completeOnboarding = async (asGuest: boolean) => {
    const cleanNickname = nicknameInput.trim() || (asGuest ? 'FocusWarrior' : '');
    const cleanPin = asGuest ? '' : syncPinInput.trim();
    const cleanGmail = asGuest ? '' : gmailInput.trim().toLowerCase();

    if (!cleanNickname) {
      setOnboardingError('Please choose a Username / Nickname (or click Quick Start).');
      return;
    }
    if (cleanPin && cleanPin.length < 4) {
      setOnboardingError('Your optional Sync PIN must be at least 4 digits/characters (or leave blank).');
      return;
    }

    // Lock in their 1 Free Additional Paid Theme choice (if not already claimed)
    const effectiveBonusId =
      claimedBonusThemeId ||
      (onboardingBonusChoice && onboardingBonusChoice !== 'dragonball'
        ? onboardingBonusChoice
        : 'bluelock');

    if (!claimedBonusThemeId && effectiveBonusId) {
      setClaimedBonusThemeId(effectiveBonusId);
      localStorage.setItem('pomodoro-bonus-theme-id', effectiveBonusId);
    }

    const bonusThemeObj = PRESET_THEMES[effectiveBonusId] || PRESET_THEMES.dragonball;
    const launchPrompt =
      themePromptInput.trim() && themePromptInput.trim() !== 'Dragon Ball'
        ? themePromptInput.trim()
        : bonusThemeObj.interestPrompt;

    let derivedKey = '';
    if (cleanPin) {
      derivedKey = await deriveSyncAccountKey(cleanNickname, cleanPin);
      setAccountSyncKey(derivedKey);
      localStorage.setItem('pomodoro-sync-account-key', derivedKey);
    }

    const now = new Date().toISOString();
    const newProfile: UserProfile = {
      nickname: cleanNickname,
      gmail: cleanGmail,
      visitorId,
      isGuest: !cleanPin && !cleanGmail,
      syncPin: cleanPin || undefined,
      accountKey: derivedKey || undefined,
      claimedBonusThemeId: effectiveBonusId,
      interestPrompt: launchPrompt,
      joinedAt: userProfile?.joinedAt || now,
      lastActive: now,
    };

    setUserProfile(newProfile);
    localStorage.setItem('pomodoro-user-profile', JSON.stringify(newProfile));
    setAssistantName(cleanNickname.toUpperCase());

    // Keep userRegistry strictly deduplicated by visitorId (no duplicate historical emails)
    setUserRegistry(prev => {
      const filtered = prev.filter(u => u.visitorId !== visitorId);
      const next = [newProfile, ...filtered].slice(0, 20);
      localStorage.setItem('pomodoro-user-registry', JSON.stringify(next));
      return next;
    });

    trackAnonymousEvent(
      'onboarding_completed',
      {
        username: cleanNickname,
        has_sync_pin: Boolean(cleanPin),
        bonus_world: effectiveBonusId,
        theme: launchPrompt,
      },
      webhookUrl
    );

    setOnboardingError('');
    setShowOnboardingModal(false);

    // If user entered a Username + Sync PIN and Cloud Sync is active, pull existing progress from their other device!
    if (derivedKey && isCloudSyncConfigured()) {
      const existingCloud = await pullCloudProfileSnapshot(derivedKey);
      if (existingCloud) {
        applySyncedSnapshot(existingCloud, `☁️ Welcome back, ${cleanNickname}! Your tasks, streak & achievements are synced.`);
        return;
      }
    }

    triggerThemeGenerationWithLoading(launchPrompt, cleanGmail, effectiveBonusId);
  };

  const handleOnboardingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void completeOnboarding(false);
  };

  // Submit Instant 5-Star In-App Feedback
  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackMessage.trim()) return;
    const senderName = userProfile?.nickname || assistantName;
    const senderGmail = userProfile?.gmail || 'anonymous@gmail.com';

    addAdminNotification({
      type: 'feedback',
      nickname: senderName,
      gmail: senderGmail,
      rating: feedbackRating,
      message: feedbackMessage.trim(),
    });

    sendEmailToOwner(
      `⭐ New ${feedbackRating}/5 Feedback on Focus Arena from ${senderName}`,
      {
        Type: 'Instant In-App Feedback',
        Nickname: senderName,
        User_Gmail: senderGmail,
        Star_Rating: `${feedbackRating} / 5 Stars`,
        Feedback_Message: feedbackMessage.trim(),
        Active_Theme: activeTheme.name,
        Timestamp: new Date().toLocaleString(),
      },
      webhookUrl
    );

    setFeedbackMessage('');
    setFeedbackSubmitted(true);
    setTimeout(() => setFeedbackSubmitted(false), 3500);
  };

  // Submit Full Google-Forms-Style Survey
  const handleGoogleSurveySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const senderName = userProfile?.nickname || assistantName;
    const senderGmail = userProfile?.gmail || 'anonymous@gmail.com';

    addAdminNotification({
      type: 'survey',
      nickname: senderName,
      gmail: senderGmail,
      rating: surveyRating,
      favoriteTheme: surveyFavTheme,
      featureRequest: surveyThemeRequest,
      message: surveyComments || `Requested Theme/Feature: ${surveyThemeRequest}`,
    });

    sendEmailToOwner(
      `📋 Full Survey Response (${surveyRating}/5⭐) from ${senderName}`,
      {
        Type: 'Full Feedback Form Response',
        Nickname: senderName,
        User_Gmail: senderGmail,
        Overall_Rating: `${surveyRating} / 5`,
        Favorite_Theme: surveyFavTheme,
        Requested_Themes_Or_Characters: surveyThemeRequest || 'None specified',
        Detailed_Feedback: surveyComments || 'None specified',
        Timestamp: new Date().toLocaleString(),
      },
      webhookUrl
    );

    setSurveyThemeRequest('');
    setSurveyComments('');
    setSurveySubmitted(true);
    setTimeout(() => {
      setSurveySubmitted(false);
      setShowGoogleSurveyModal(false);
    }, 2200);
  };

  // Calendar (.ics & Google Calendar) + Microsoft OneNote Sync Helpers
  const handleGoogleCalendarSync = () => {
    const pendingTasks = tasks.filter(t => !t.completed).map(t => `• ${t.text}`).join('\n');
    const title = encodeURIComponent(`⚡ Focus Arena Session (${activeTheme.name})`);
    const details = encodeURIComponent(
      `Focus Session in Focus Arena by ${APP_CONFIG.OWNER_NAME}\n\nTasks to Complete:\n${
        pendingTasks || '• Deep Focus Session'
      }\n\nReminder after session: ${sessionReminderText || 'None'}`
    );
    const start = new Date();
    const end = new Date(start.getTime() + (workDuration * 60 + workSecondsExtra) * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const gcalUrl = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&dates=${fmt(
      start
    )}/${fmt(end)}`;
    window.open(gcalUrl, '_blank', 'noopener,noreferrer');
  };

  const handleDownloadIcsCalendar = () => {
    const start = new Date();
    const end = new Date(start.getTime() + (workDuration * 60 + workSecondsExtra) * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const pendingTasks = tasks.filter(t => !t.completed).map(t => `- ${t.text}`).join('\\n');
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Focus Arena by Ammar Akhund//EN',
      'BEGIN:VEVENT',
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:Focus Arena Session (${activeTheme.name})`,
      `DESCRIPTION:Tasks:\\n${pendingTasks || 'Deep Focus'}\\nReminder: ${sessionReminderText || 'None'}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'focus-arena-session.ics';
    link.click();
    setSyncSuccessMsg('✓ Downloaded .ics Calendar event for Outlook / Apple Calendar!');
    setTimeout(() => setSyncSuccessMsg(''), 3500);
  };

  const handleOneNoteSync = () => {
    const dateStr = new Date().toLocaleDateString();
    const noteBody = [
      `📓 FOCUS ARENA — SESSION NOTES (${dateStr})`,
      `Theme: ${activeTheme.name} | ${activeTheme.powerLabel}: ${powerLevel.toLocaleString()}`,
      `Post-Session Reminder: ${sessionReminderText || 'None'}`,
      ``,
      `✅ COMPLETED TASKS:`,
      ...(tasks.filter(t => t.completed).map(t => `[x] ${t.text}`) || ['None yet']),
      ``,
      `⏳ PENDING TASKS:`,
      ...(tasks.filter(t => !t.completed).map(t => `[ ] ${t.text}`) || ['All clear!']),
      ``,
      `— Exported from Focus Arena by ${APP_CONFIG.OWNER_NAME}`,
    ].join('\n');

    navigator.clipboard.writeText(noteBody).then(() => {
      setSyncSuccessMsg(
        '✓ Structured checklist copied! Paste (Ctrl+V) directly into Microsoft OneNote or Notion!'
      );
      setTimeout(() => setSyncSuccessMsg(''), 4500);
    });
  };

  // Export CSV for Owner Admin
  const handleExportUsersCsv = () => {
    const rows = [
      ['Nickname', 'Gmail', 'Theme Interest', 'Joined At', 'Last Active'],
      ...userRegistry.map(u => [u.nickname, u.gmail, u.interestPrompt, u.joinedAt, u.lastActive]),
    ];
    const csv = rows.map(r => r.map(v => `"${(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'focus-arena-users.csv';
    link.click();
  };

  // Format Time & Accurate Metrics
  const mins = Math.floor(timeLeft / 60).toString().padStart(2, '0');
  const secs = (timeLeft % 60).toString().padStart(2, '0');
  const completedCount = tasks.filter(t => t.completed).length;
  const progressTo9000 = Math.min(100, Math.round((powerLevel / APP_CONFIG.OVER_9000_THRESHOLD) * 100));
  const activeUsersCount = Math.max(1, liveOnlineUsers.length);
  const currentThemeUnlockedCount = activeTheme.milestones.filter(
    m => unlockedAchievementIds.includes(m.id) || powerLevel >= m.threshold
  ).length;
  const soundscapeFriendlyName: Record<SoundscapeType, string> = {
    off: 'Off',
    rain: 'Rain',
    brown: 'Brown Noise',
    lofi: 'Lo-Fi Glow',
  };
  const isAnyMusicActive =
    Boolean(spotifyLiveTrack?.isPlaying) ||
    activeSoundscape !== 'off' ||
    isMusicPlaying ||
    externalMusicActive;

  return (
    <div
      className={`app-container dbz-bg ${isRunning && mode === 'Work' ? 'focus-mode' : ''}`}
      style={{
        backgroundImage: activeTheme.bgImageUrl
          ? `url(${activeTheme.bgImageUrl})`
          : activeTheme.bgCssGradient,
      }}
    >
      {/* 3D Interactive Core Canvas (Code-Split Lazy Loaded for Fast Mobile Startup) */}
      <div className="canvas-container">
        <Suspense
          fallback={
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              <div
                style={{
                  width: '150px',
                  height: '150px',
                  borderRadius: '50%',
                  background: `radial-gradient(circle, ${activeTheme.accent}, ${activeTheme.primary} 60%, transparent)`,
                  opacity: 0.45,
                  filter: 'blur(6px)',
                }}
              />
            </div>
          }
        >
          <AvatarCanvas
            mode={mode}
            isRunning={isRunning}
            theme={activeTheme}
            burstTrigger={burstTrigger}
          />
        </Suspense>
      </div>

      {/* Real-Time AI Theme Generation Processing Overlay */}
      {isGeneratingTheme && (
        <div className="modal-backdrop" style={{ zIndex: 90 }}>
          <div className="modal-card" style={{ textAlign: 'center', alignItems: 'center' }}>
            <div style={{ fontSize: '3rem', animation: 'float 1.5s infinite' }}>⚡</div>
            <h2>Synthesizing Custom AI World...</h2>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--accent)', fontWeight: 700 }}>
              {themeGenStage}
            </p>
            <div className="power-bar-track" style={{ height: '12px', marginTop: '8px' }}>
              <div className="power-bar-fill" style={{ width: `${themeGenProgress}%` }} />
            </div>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              {themeGenProgress}% Complete — Building 4K Environment & 3D Orb Shaders
            </span>
          </div>
        </div>
      )}

      {/* Welcome to Premium AI Theme Banner */}
      {welcomeThemeBanner && (
        <div className="achievement-toast major" role="status" aria-live="polite" style={{ zIndex: 75 }}>
          <div style={{ fontSize: '2rem' }}>✨</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fde047' }}>
              FOCUS ARENA UPDATE
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 900, color: '#fff' }}>
              {welcomeThemeBanner}
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Dismiss notification"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }}
            onClick={() => setWelcomeThemeBanner(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Achievement Unlocked Banner (Queue Toast) */}
      {currentToast && (
        <div className={`achievement-toast ${currentToast.isMajor ? 'major' : ''}`} role="status" aria-live="polite">
          <div style={{ fontSize: '2.4rem', lineHeight: 1 }}>{currentToast.icon}</div>
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: '0.7rem',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
                color: currentToast.isMajor ? '#fde047' : 'var(--accent)',
                fontWeight: 800,
              }}
            >
              {currentToast.isMajor ? '⚡ LEGENDARY MILESTONE UNLOCKED ⚡' : '🏆 Achievement Unlocked'}
            </div>
            <div style={{ fontSize: '1.1rem', fontWeight: 900, color: '#fff', marginTop: '2px' }}>
              {currentToast.title}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {currentToast.subtitle}
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Dismiss achievement toast"
            style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
            onClick={() => setCurrentToast(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Post-Session Reminder Pop-Up Alert */}
      {reminderAlertBanner && (
        <div className="achievement-toast major" style={{ top: '9.5rem' }}>
          <div style={{ fontSize: '2.2rem' }}>⏰</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fde047', letterSpacing: '1px' }}>
              POST-SESSION REMINDER
            </div>
            <div style={{ fontSize: '1rem', fontWeight: 800, color: '#fff', marginTop: '2px' }}>
              {reminderAlertBanner}
            </div>
          </div>
          <button
            onClick={() => {
              setReminderAlertBanner(null);
              setSessionReminderText('');
              setReminderDraftInput('');
            }}
            style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
          >
            ✓ Done
          </button>
        </div>
      )}

      {/* Top Navigation & Community Bar */}
      <div className="top-nav-bar">
        <button
          className="nav-pill active-dot"
          onClick={() => {
            setNicknameInput(userProfile?.nickname || assistantName);
            setGmailInput(userProfile?.gmail || '');
            setShowAccountModal(true);
          }}
          title="Account, Bonus World & Sign Out"
        >
          <span>
            {isOwner ? '👑 ' : userProfile?.gmail ? '👤 ' : '⚡ '}
            {userProfile?.nickname || assistantName}
          </span>
          {isProMember || isOwner ? (
            <span
              style={{
                background: 'linear-gradient(135deg, #facc15, #f97316)',
                color: '#090d16',
                fontSize: '0.65rem',
                fontWeight: 900,
                padding: '1px 6px',
                borderRadius: '999px',
              }}
            >
              PRO
            </span>
          ) : (
            <span
              style={{
                background: 'rgba(255,255,255,0.12)',
                color: '#cbd5e1',
                fontSize: '0.62rem',
                fontWeight: 700,
                padding: '1px 6px',
                borderRadius: '999px',
              }}
            >
              {userProfile?.gmail ? 'FREE' : 'GUEST'}
            </span>
          )}
        </button>

        <button
          className="nav-pill"
          onClick={() => setShowThemeModal(true)}
          title="Customize or Generate AI Theme by Interest"
        >
          🎨 {activeTheme.badge}
        </button>

        <button
          className="nav-pill"
          onClick={() => setShowStatsModal(true)}
          style={{
            borderColor: focusMetrics.streak > 0 ? '#fb923c' : 'rgba(255,255,255,0.16)',
          }}
          title="Focus Analytics, Daily Minutes & Study Streak"
        >
          {focusMetrics.streak > 0 ? `🔥 ${focusMetrics.streak}d Streak` : '📊 Stats'}
        </button>

        <button
          type="button"
          className="nav-pill"
          onClick={() => setShowAchievementsModal(true)}
          aria-label={`Achievements: ${currentThemeUnlockedCount} of ${activeTheme.milestones.length} unlocked`}
          title="View Power Milestones & Achievements"
        >
          🏆 {currentThemeUnlockedCount}/{activeTheme.milestones.length}
        </button>

        <button
          type="button"
          className="nav-pill"
          onClick={() => setShowUsersModal(true)}
          aria-label={`${activeUsersCount} ${activeUsersCount === 1 ? 'Warrior' : 'Warriors'} online now`}
          title="See Warriors Focusing Online Right Now"
        >
          🟢 {activeUsersCount} {activeUsersCount === 1 ? 'Warrior' : 'Warriors'}
        </button>

        <button
          type="button"
          className="nav-pill"
          onClick={() => setShowFeedbackModal(true)}
          style={{ borderColor: 'var(--primary)' }}
          title="Send Feedback or Suggest a New World"
        >
          💬 Feedback
        </button>

        <button
          type="button"
          className="nav-pill"
          onClick={toggleTasksPrivacy}
          aria-pressed={isTasksPrivate}
          aria-label={isTasksPrivate ? 'Show hidden tasks' : 'Hide and blur written tasks for privacy'}
          style={{
            borderColor: isTasksPrivate ? '#f59e0b' : 'rgba(255,255,255,0.16)',
            background: isTasksPrivate ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255,255,255,0.06)',
            color: isTasksPrivate ? '#fde047' : 'white',
          }}
          title={isTasksPrivate ? 'Tasks are hidden/blurred (Click to reveal)' : 'Hide & blur your written tasks for privacy'}
        >
          {isTasksPrivate ? '🙈 Tasks Hidden' : '👁️ Privacy'}
        </button>

        {/* Simple, Zero-Jargon Music & Focus Sounds Button */}
        {spotifyConnected && spotifyLiveTrack ? (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
            <button
              type="button"
              className="nav-pill"
              onClick={handleToggleMusicButton}
              aria-label={spotifyLiveTrack.isPlaying ? 'Pause Spotify playback' : 'Resume Spotify playback'}
              style={{
                borderRadius: '999px 0 0 999px',
                borderColor: spotifyLiveTrack.isPlaying ? '#1db954' : 'rgba(255,255,255,0.16)',
                background: spotifyLiveTrack.isPlaying ? 'rgba(29, 185, 84, 0.22)' : 'rgba(255,255,255,0.06)',
                maxWidth: '200px',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={`${spotifyLiveTrack.isPlaying ? 'Playing' : 'Paused'} on ${spotifyLiveTrack.deviceName}: ${spotifyLiveTrack.trackName} — ${spotifyLiveTrack.artistName}`}
            >
              {spotifyLiveTrack.isPlaying ? '🟢 🎵' : '⏸️ 🎵'}{' '}
              {spotifyLiveTrack.trackName.slice(0, 18)}
              {spotifyLiveTrack.trackName.length > 18 ? '…' : ''}
            </button>
            <button
              type="button"
              className="nav-pill"
              onClick={() => setShowMusicDock(!showMusicDock)}
              aria-expanded={showMusicDock}
              aria-label="Open Music and Focus Sounds menu"
              style={{
                borderRadius: '0 999px 999px 0',
                padding: '0.42rem 0.55rem',
                borderLeft: 'none',
                borderColor: showMusicDock ? 'var(--primary)' : 'rgba(255,255,255,0.16)',
              }}
              title="Open Music & Focus Sounds"
            >
              ▾
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="nav-pill"
            onClick={() => setShowMusicDock(!showMusicDock)}
            aria-expanded={showMusicDock}
            aria-label="Open Music and Focus Sounds"
            style={{
              borderColor: isAnyMusicActive
                ? '#1db954'
                : showMusicDock
                ? 'var(--primary)'
                : 'rgba(255,255,255,0.16)',
              background: isAnyMusicActive
                ? 'rgba(29, 185, 84, 0.2)'
                : 'rgba(255,255,255,0.06)',
            }}
            title="Play Focus Sounds or Spotify Playlists"
          >
            {activeSoundscape !== 'off'
              ? `🌊 ${soundscapeFriendlyName[activeSoundscape]}`
              : isMusicPlaying
              ? '🟢 🎵 Playing'
              : externalMusicActive
              ? '🟢 🎵 Spotify App'
              : spotifyConnected
              ? '🎧 Spotify Ready'
              : '🎵 Music'}
          </button>
        )}

        <button
          className="nav-pill"
          onClick={() => {
            setReminderDraftInput(sessionReminderText);
            setReminderConfirmMsg('');
            setShowReminderSyncModal(true);
          }}
          style={{
            borderColor: sessionReminderText ? '#4ade80' : 'rgba(255,255,255,0.16)',
          }}
          title="Set Post-Session Reminder & Sync with OneNote / Calendar"
        >
          ⏰ {sessionReminderText ? `Reminder Set ✓` : 'Reminder & Sync'}
        </button>

        <button
          className="nav-pill"
          onClick={() => setShowProModal(true)}
          style={{
            background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.28), rgba(59, 130, 246, 0.25))',
            borderColor: '#facc15',
          }}
          title={`Explore Focus Arena Pro (${APP_CONFIG.PRO_PRICE_DISPLAY}) & All 14+ 4K Worlds`}
        >
          💎 Pro
        </button>

        {/* Owner-Only Notification Inbox Bar! */}
        {isOwner && (
          <button
            className="nav-pill"
            onClick={() => {
              setShowAdminInboxModal(true);
              setAdminNotifications(prev => {
                const marked = prev.map(n => ({ ...n, read: true }));
                localStorage.setItem('pomodoro-admin-notifications', JSON.stringify(marked));
                return marked;
              });
            }}
            style={{
              background: unreadAdminCount > 0 ? 'rgba(239, 68, 68, 0.25)' : 'rgba(250, 204, 21, 0.15)',
              borderColor: unreadAdminCount > 0 ? '#ef4444' : '#facc15',
            }}
            title="Owner-Only Admin Notification Inbox (View Feedback & User Sign-Ins)"
          >
            🔔 Admin Inbox
            <span
              style={{
                background: unreadAdminCount > 0 ? '#ef4444' : 'rgba(255,255,255,0.2)',
                color: '#fff',
                fontSize: '0.68rem',
                fontWeight: 900,
                padding: '1px 6px',
                borderRadius: '999px',
              }}
            >
              {adminNotifications.length}
            </span>
          </button>
        )}
      </div>

      {/* Persistent Floating Music & Focus Sounds Dock (100% Zero Tech Jargon!) */}
      <div
        className={`music-floating-dock ${showMusicDock ? '' : 'minimized'}`}
        role="dialog"
        aria-label="Music and Focus Sounds"
        aria-hidden={!showMusicDock}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.94rem' }}>
              🎵 Music & Focus Sounds
            </div>
            <div
              style={{
                fontSize: '0.74rem',
                color: isAnyMusicActive ? '#4ade80' : 'var(--text-muted)',
              }}
            >
              {spotifyConnected
                ? spotifyLiveTrack
                  ? `● ${spotifyLiveTrack.isPlaying ? 'Playing' : 'Paused'} on ${spotifyLiveTrack.deviceName}`
                  : '● Spotify connected — play a song on Spotify'
                : activeSoundscape !== 'off'
                ? `● Playing ${soundscapeFriendlyName[activeSoundscape]}`
                : isMusicPlaying
                ? '● Playing right here in Focus Arena'
                : externalMusicActive
                ? '● Listening on your Spotify App'
                : '● Tap any sound or playlist below to start'}
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Close Music and Focus Sounds"
            style={{ padding: '0.32rem 0.7rem', fontSize: '0.78rem' }}
            onClick={() => setShowMusicDock(false)}
          >
            Done ▾
          </button>
        </div>

        {/* Section 1: Instant 1-Tap Focus Sounds (No Login Required) */}
        <div
          style={{
            padding: '0.68rem 0.78rem',
            borderRadius: '14px',
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.12)',
            display: 'flex',
            flexDirection: 'column',
            gap: '7px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
              🌊 Instant Focus Sounds (No Login)
            </span>
            {activeSoundscape !== 'off' && (
              <span style={{ fontSize: '0.7rem', color: '#4ade80', fontWeight: 700 }}>● Playing</span>
            )}
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {(
              [
                { id: 'rain', label: '🌧️ Rain' },
                { id: 'brown', label: '🌊 Brown Noise' },
                { id: 'lofi', label: '🌌 Lo-Fi Glow' },
                { id: 'off', label: '🔇 Mute' },
              ] as { id: SoundscapeType; label: string }[]
            ).map(sc => (
              <button
                key={sc.id}
                type="button"
                className={`theme-chip ${activeSoundscape === sc.id ? 'selected' : ''}`}
                aria-pressed={activeSoundscape === sc.id}
                style={{ fontSize: '0.74rem', padding: '0.32rem 0.65rem' }}
                onClick={() => handleSelectSoundscape(sc.id)}
              >
                {sc.label}
              </button>
            ))}
          </div>
          {activeSoundscape !== 'off' && (
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.72rem', color: '#e2e8f0' }}>
              <span>Volume</span>
              <input
                type="range"
                aria-label="Focus sound volume"
                min="0.05"
                max="0.9"
                step="0.05"
                value={soundscapeVolume}
                onChange={e => setSoundscapeVolume(parseFloat(e.target.value))}
                style={{ flex: 1, accentColor: 'var(--primary)' }}
              />
            </label>
          )}
        </div>

        {/* Section 2: Simple Spotify Connection (1-Click OAuth when enabled, OR Easy App Companion — ZERO Tech Jargon!) */}
        <div
          style={{
            padding: '0.72rem 0.8rem',
            borderRadius: '14px',
            background:
              spotifyConnected || externalMusicActive
                ? 'rgba(29, 185, 84, 0.12)'
                : 'rgba(255, 255, 255, 0.05)',
            border:
              spotifyConnected || externalMusicActive
                ? '1px solid rgba(29, 185, 84, 0.5)'
                : '1px solid rgba(255, 255, 255, 0.12)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          {spotifyConnected ? (
            <>
              {spotifyLiveTrack ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  {spotifyLiveTrack.albumArt && (
                    <img
                      src={spotifyLiveTrack.albumArt}
                      alt={spotifyLiveTrack.trackName}
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '8px',
                        objectFit: 'cover',
                        flexShrink: 0,
                      }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.84rem',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {spotifyLiveTrack.trackName}
                    </div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        color: '#cbd5e1',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {spotifyLiveTrack.artistName}
                    </div>
                    <div style={{ fontSize: '0.68rem', color: '#4ade80', marginTop: '2px' }}>
                      {spotifyLiveTrack.isPlaying ? '▶ Listening on ' : '⏸ Paused on '}
                      {spotifyLiveTrack.deviceName}
                    </div>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: '0.76rem', color: '#e2e8f0', lineHeight: 1.4 }}>
                  🎧 Spotify is connected! Start any song in your Spotify app and it will show up here automatically.
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="task-action-btn"
                    aria-label="Previous song"
                    onClick={() => handleExternalSpotifyControl('previous')}
                    title="Previous song"
                  >
                    ⏮️
                  </button>
                  <button
                    type="button"
                    className="task-action-btn"
                    aria-label={spotifyLiveTrack?.isPlaying ? 'Pause Spotify' : 'Play Spotify'}
                    onClick={() =>
                      handleExternalSpotifyControl(spotifyLiveTrack?.isPlaying ? 'pause' : 'play')
                    }
                    title="Play or Pause"
                  >
                    {spotifyLiveTrack?.isPlaying ? '⏸️ Pause' : '▶️ Play'}
                  </button>
                  <button
                    type="button"
                    className="task-action-btn"
                    aria-label="Next song"
                    onClick={() => handleExternalSpotifyControl('next')}
                    title="Next song"
                  >
                    ⏭️
                  </button>
                </div>
                <button
                  type="button"
                  className="task-action-btn"
                  style={{ borderColor: 'rgba(239,68,68,0.5)', color: '#fca5a5' }}
                  onClick={handleDisconnectSpotify}
                >
                  Disconnect
                </button>
              </div>
            </>
          ) : spotifyClientId.trim() ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#f8fafc' }}>
                  🎧 Connect Your Spotify
                </div>
                <div style={{ fontSize: '0.71rem', color: '#cbd5e1', marginTop: '2px' }}>
                  1-click login to see & control your Spotify app
                </div>
              </div>
              <button
                type="button"
                style={{
                  padding: '0.45rem 0.85rem',
                  fontSize: '0.78rem',
                  background: '#1db954',
                  color: '#04120a',
                  fontWeight: 800,
                  boxShadow: '0 0 12px rgba(29, 185, 84, 0.45)',
                  animation: 'none',
                  flexShrink: 0,
                }}
                onClick={handleConnectSpotify}
              >
                Log in with Spotify
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
                🎧 Using Your Own Spotify App?
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.75rem',
                    fontSize: '0.76rem',
                    background: '#1db954',
                    color: '#04120a',
                    fontWeight: 800,
                    boxShadow: 'none',
                    animation: 'none',
                  }}
                  onClick={() => window.open(getSpotifyWebUrl(activeMusicEmbed), '_blank', 'noopener,noreferrer')}
                >
                  Open Spotify ↗
                </button>
                <button
                  type="button"
                  className="outline"
                  aria-pressed={externalMusicActive}
                  style={{
                    flex: 1,
                    padding: '0.45rem 0.7rem',
                    fontSize: '0.75rem',
                    borderColor: externalMusicActive ? '#1db954' : 'rgba(255,255,255,0.22)',
                    background: externalMusicActive ? 'rgba(29, 185, 84, 0.2)' : 'rgba(255,255,255,0.05)',
                    color: externalMusicActive ? '#86efac' : '#f8fafc',
                  }}
                  onClick={toggleExternalMusicActive}
                >
                  {externalMusicActive ? '✓ Listening Externally' : '🎵 Listening on My App'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: Built-In Focus Playlists & Any Spotify/Apple Music Link */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
          <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#f8fafc' }}>
            🎶 Play a Focus Playlist Right Here
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {MUSIC_PRESETS.map(preset => (
              <button
                key={preset.id}
                type="button"
                className={`theme-chip ${activeMusicEmbed === preset.embedUrl ? 'selected' : ''}`}
                aria-pressed={activeMusicEmbed === preset.embedUrl}
                style={{ fontSize: '0.73rem', padding: '0.32rem 0.65rem' }}
                onClick={() => handleSelectMusicPreset(preset)}
              >
                {preset.label}
              </button>
            ))}
          </div>

          {/* Interactive Spotify or Apple Music Player */}
          <div
            style={{
              borderRadius: '12px',
              overflow: 'hidden',
              minHeight: '152px',
              background: 'rgba(0,0,0,0.35)',
            }}
          >
            {isAppleMusicEmbed ? (
              <iframe
                title="Apple Music Player"
                allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
                height="152"
                style={{ width: '100%', border: 'none', borderRadius: '12px' }}
                src={activeMusicEmbed}
              />
            ) : (
              <div ref={spotifyEmbedContainerRef} />
            )}
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              type="url"
              className="input-field"
              aria-label="Paste a Spotify or Apple Music link"
              placeholder="Paste any Spotify or Apple Music link..."
              value={customMusicUrlInput}
              onChange={e => setCustomMusicUrlInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  const converted = convertToMusicEmbedUrl(customMusicUrlInput);
                  if (!converted) {
                    setMusicError('Please paste a link from Spotify or Apple Music (tap Share → Copy Link).');
                    return;
                  }
                  setActiveMusicEmbed(converted);
                  localStorage.setItem('pomodoro-music-embed', converted);
                  setCustomMusicUrlInput('');
                  setMusicError('');
                }
              }}
              style={{ padding: '0.5rem 0.75rem', fontSize: '0.8rem' }}
            />
            <button
              type="button"
              style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}
              onClick={() => {
                const converted = convertToMusicEmbedUrl(customMusicUrlInput);
                if (!converted) {
                  setMusicError('Please paste a link from Spotify or Apple Music (tap Share → Copy Link).');
                  return;
                }
                setActiveMusicEmbed(converted);
                localStorage.setItem('pomodoro-music-embed', converted);
                setCustomMusicUrlInput('');
                setMusicError('');
              }}
            >
              Play
            </button>
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            Tip: In Spotify, tap <strong>Share → Copy Link</strong>, then paste it above.
          </div>
        </div>

        {musicError && (
          <div role="alert" style={{ color: '#fca5a5', fontSize: '0.74rem', fontWeight: 600 }}>
            {musicError}
          </div>
        )}
      </div>

      {/* Creator Branding, Accessibility & Legal Trust Footer Bar */}
      <footer className="creator-footer-bar">
        <span>
          ⚡ Built by <strong>{APP_CONFIG.OWNER_NAME}</strong>
        </span>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          className="footer-link-btn"
          style={{ color: '#7dd3fc', fontWeight: 700 }}
          onClick={() => {
            setNicknameInput(userProfile?.nickname || assistantName);
            setGmailInput(userProfile?.gmail || '');
            setShowAccountModal(true);
          }}
          title="Adjust Text Size, High Contrast & Reduce Motion"
        >
          ♿ Easy View
        </button>
        <span aria-hidden="true">•</span>
        <a href={APP_CONFIG.OWNER_LINKEDIN_URL} target="_blank" rel="noopener noreferrer">
          LinkedIn ↗
        </a>
        <span aria-hidden="true">•</span>
        <a href={APP_CONFIG.OWNER_GITHUB_URL} target="_blank" rel="noopener noreferrer">
          GitHub ↗
        </a>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          className="footer-link-btn"
          onClick={() => setShowLegalModal('privacy')}
        >
          Privacy
        </button>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          className="footer-link-btn"
          onClick={() => setShowLegalModal('terms')}
        >
          Terms
        </button>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          className="footer-link-btn"
          style={{ color: '#fde047', fontWeight: 700 }}
          onClick={() => setShowProModal(true)}
        >
          💎 Pro ({APP_CONFIG.PRO_PRICE_DISPLAY})
        </button>
      </footer>

      {/* Main Two-Panel Floating UI */}
      <div className={`ui-layer mobile-tab-${mobileTab} ${isTasksExpanded ? 'tasks-expanded' : ''}`}>
        {/* Left Panel: Persona Assistant Chat */}
        <div
          className={`panel-wrapper panel-wrapper-left ${
            isLeftOpen && !isTasksExpanded ? '' : 'closed'
          }`}
        >
          <div className="panel panel-left">
            {isEditingName ? (
              <input
                type="text"
                value={assistantName}
                onChange={e => setAssistantName(e.target.value)}
                onBlur={() => setIsEditingName(false)}
                onKeyDown={e => e.key === 'Enter' && setIsEditingName(false)}
                autoFocus
                style={{
                  fontSize: '1.5rem',
                  fontWeight: 700,
                  background: 'transparent',
                  border: 'none',
                  borderBottom: '2px solid var(--primary)',
                  color: 'white',
                  outline: 'none',
                  width: '100%',
                  margin: 0,
                  fontFamily: 'inherit',
                }}
              />
            ) : (
              <h2
                onClick={() => setIsEditingName(true)}
                style={{ cursor: 'pointer', margin: 0, display: 'flex', alignItems: 'center' }}
                title="Click to rename persona header"
              >
                {assistantName}
                <span
                  style={{
                    fontSize: '0.8rem',
                    opacity: 0.45,
                    marginLeft: '8px',
                    fontWeight: 'normal',
                  }}
                >
                  ✎
                </span>
              </h2>
            )}

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <label htmlFor="persona-select" style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                Coach:
              </label>
              <select
                id="persona-select"
                aria-label="Choose AI coach persona"
                value={aiPersonality}
                onChange={e => setAiPersonality(e.target.value)}
                style={{
                  background: 'rgba(255,255,255,0.06)',
                  color: 'white',
                  border: '1px solid var(--glass-border)',
                  padding: '6px 10px',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                {activeTheme.personas.map(p => (
                  <option key={p.id} value={p.id} style={{ color: 'black' }}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Multi-Turn AI Coach Chat Thread */}
            <div className="chat-box" aria-live="polite" aria-label="AI Coach conversation">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '6px',
                  paddingBottom: '4px',
                  borderBottom: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'var(--accent)',
                    fontWeight: 800,
                    letterSpacing: '0.5px',
                    textTransform: 'uppercase',
                  }}
                >
                  {currentPersona.characterName} • {activeTheme.badge}
                </span>
                {chatHistory.length > 1 && (
                  <button
                    type="button"
                    className="footer-link-btn"
                    style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}
                    onClick={() => setChatHistory([createInitialGreetingTurn(currentPersona)])}
                    title="Reset conversation"
                  >
                    ↺ New Chat
                  </button>
                )}
              </div>

              {chatHistory.map(turn => (
                <div
                  key={turn.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: turn.sender === 'user' ? 'flex-end' : 'flex-start',
                    gap: '3px',
                  }}
                >
                  <div
                    style={{
                      background:
                        turn.sender === 'user'
                          ? 'rgba(255, 255, 255, 0.12)'
                          : 'linear-gradient(135deg, var(--primary), var(--secondary))',
                      border:
                        turn.sender === 'user'
                          ? '1px solid rgba(255, 255, 255, 0.2)'
                          : 'none',
                      padding: '11px 14px',
                      borderRadius:
                        turn.sender === 'user'
                          ? '15px 15px 4px 15px'
                          : '15px 15px 15px 4px',
                      maxWidth: '94%',
                      lineHeight: '1.48',
                      fontSize: '0.88rem',
                      color: '#ffffff',
                      boxShadow: '0 4px 14px rgba(0,0,0,0.22)',
                      wordBreak: 'break-word',
                    }}
                  >
                    {turn.text}
                  </div>
                  <span style={{ fontSize: '0.64rem', color: 'rgba(203, 213, 225, 0.65)', padding: '0 4px' }}>
                    {turn.sender === 'user' ? 'You' : turn.author} • {turn.timestamp}
                  </span>
                </div>
              ))}

              {isTyping && (
                <div
                  style={{
                    fontSize: '0.76rem',
                    color: 'var(--accent)',
                    fontWeight: 700,
                    padding: '4px 6px',
                  }}
                >
                  {currentPersona.characterName} is thinking...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Smart Quick Action Prompts */}
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
                onClick={() =>
                  handleAIInteraction('How should I start and organize my tasks?', undefined, undefined, true)
                }
              >
                ⚡ Plan Tasks
              </button>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
                onClick={() =>
                  handleAIInteraction('Break down my top task step by step', undefined, undefined, true)
                }
              >
                🧩 Break Down #1
              </button>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
                onClick={() =>
                  handleAIInteraction('Motivate me to stay locked in!', undefined, undefined, true)
                }
              >
                🔥 Motivate
              </button>
              <button
                type="button"
                className="theme-chip"
                style={{ fontSize: '0.71rem', padding: '0.3rem 0.6rem' }}
                onClick={() =>
                  handleAIInteraction('Tell me some cool lore or a fun fact about your world!', undefined, undefined, true)
                }
              >
                📖 Lore
              </button>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                className="input-field"
                aria-label={`Chat with ${currentPersona.characterName}`}
                placeholder={`Ask ${currentPersona.characterName} anything, study tips, or lore...`}
                value={userInput}
                onChange={e => setUserInput(e.target.value)}
                onKeyDown={handleChatSubmit}
                disabled={isTyping}
                style={{ flex: 1, padding: '0.7rem 0.85rem' }}
              />
              <button
                type="button"
                aria-label="Send message to AI Coach"
                disabled={isTyping || !userInput.trim()}
                style={{ padding: '0.7rem 0.95rem', fontSize: '0.88rem' }}
                onClick={() => {
                  if (!userInput.trim()) return;
                  const msg = userInput.trim();
                  setUserInput('');
                  void handleAIInteraction(msg, undefined, undefined, true);
                }}
              >
                ➤
              </button>
            </div>
          </div>
          <button
            type="button"
            className="toggle-btn toggle-left"
            aria-label={
              isLeftOpen && !isTasksExpanded ? 'Collapse AI Coach panel' : 'Expand AI Coach panel'
            }
            aria-expanded={isLeftOpen && !isTasksExpanded}
            onClick={() => {
              if (isTasksExpanded) {
                setIsTasksExpanded(false);
                setIsLeftOpen(true);
              } else {
                setIsLeftOpen(!isLeftOpen);
              }
            }}
          >
            {isLeftOpen && !isTasksExpanded ? '◀' : '▶'}
          </button>
        </div>

        {/* Right Panel: Pomodoro Timer, Power Level & Expandable Zero-Shake Task Workspace */}
        <div
          className={`panel-wrapper panel-wrapper-right ${isRightOpen ? '' : 'closed'} ${
            isTasksExpanded ? 'expanded' : ''
          }`}
        >
          <button
            type="button"
            className="toggle-btn toggle-right"
            aria-label={isRightOpen ? 'Collapse Timer and Tasks panel' : 'Expand Timer and Tasks panel'}
            aria-expanded={isRightOpen}
            onClick={() => {
              if (isTasksExpanded) setIsTasksExpanded(false);
              setIsRightOpen(!isRightOpen);
            }}
          >
            {isRightOpen ? '▶' : '◀'}
          </button>

          {/* ZERO-LAYOUT-SHIFT Floating Full-Task Preview (Position Absolute + Pointer Events None = 0px Shaking Guaranteed!) */}
          {!isTasksExpanded &&
            !isTasksPrivate &&
            hoveredTaskId &&
            (() => {
              const hTask = tasks.find(t => t.id === hoveredTaskId);
              if (!hTask || hTask.text.length <= 24) return null;
              return (
                <div className="task-floating-preview" aria-hidden="true">
                  <div
                    style={{
                      fontSize: '0.68rem',
                      color: 'var(--accent)',
                      fontWeight: 800,
                      letterSpacing: '0.6px',
                      textTransform: 'uppercase',
                      marginBottom: '4px',
                    }}
                  >
                    Full Task Preview
                  </div>
                  <div style={{ fontSize: '0.88rem', color: '#f8fafc', lineHeight: 1.45, wordBreak: 'break-word' }}>
                    {hTask.text}
                  </div>
                </div>
              );
            })()}

          <div className={`panel panel-right ${isTasksExpanded ? 'expanded' : ''}`}>
            {isTasksExpanded ? (
              /* Sleek Compact Horizontal Timer Strip when Task Bar is Expanded in Full Screen */
              <div
                className="expanded-timer-strip"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '10px',
                  padding: '0.65rem 0.9rem',
                  borderRadius: '16px',
                  background: 'rgba(0, 0, 0, 0.28)',
                  border: '1px solid rgba(255, 255, 255, 0.12)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      letterSpacing: '1px',
                      color: 'var(--accent)',
                    }}
                  >
                    {mode}
                  </span>
                  <button
                    type="button"
                    className="footer-link-btn"
                    onClick={() => {
                      setIsTasksExpanded(false);
                      handleTimerClick();
                    }}
                    title="Click to edit timer minutes and seconds"
                    style={{
                      fontSize: '1.85rem',
                      fontWeight: 900,
                      fontFamily: 'monospace',
                      color: '#ffffff',
                      textShadow: '0 0 18px var(--primary-glow)',
                      textDecoration: 'none',
                      padding: 0,
                    }}
                  >
                    {mins}:{secs}
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { label: '25/5', w: 25, b: 5 },
                    { label: '50/10', w: 50, b: 10 },
                    { label: '90/20', w: 90, b: 20 },
                  ].map(p => (
                    <button
                      key={p.label}
                      type="button"
                      className={`theme-chip ${
                        workDuration === p.w && breakDuration === p.b && workSecondsExtra === 0
                          ? 'selected'
                          : ''
                      }`}
                      style={{ fontSize: '0.7rem', padding: '0.24rem 0.55rem' }}
                      onClick={() => handleApplyPomodoroPreset(p.w, p.b)}
                    >
                      {p.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    style={{ padding: '0.45rem 1rem', fontSize: '0.82rem' }}
                    onClick={toggleTimer}
                  >
                    {isRunning ? 'Pause' : 'Start Focus'}
                  </button>
                  <button
                    type="button"
                    className="outline"
                    style={{ padding: '0.45rem 0.85rem', fontSize: '0.82rem' }}
                    onClick={() => switchMode(mode === 'Work' ? 'Break' : 'Work')}
                  >
                    {mode === 'Work' ? 'Break' : 'Work'}
                  </button>
                </div>
              </div>
            ) : (
              <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <h2>{mode} Time</h2>
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    background: 'rgba(0,0,0,0.3)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                  }}
                  title="Set Work Minutes and Seconds"
                >
                  <input
                    type="number"
                    min="0"
                    value={workDuration}
                    onChange={e => handleWorkMinChange(parseInt(e.target.value, 10) || 0)}
                    style={{
                      width: '32px',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--glass-border)',
                      color: 'white',
                      textAlign: 'center',
                      fontSize: '0.8rem',
                    }}
                    disabled={isRunning}
                  />
                  <span style={{ fontSize: '0.68rem', color: 'var(--accent)', fontWeight: 700 }}>min</span>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={workSecondsExtra}
                    onChange={e => handleWorkSecChange(parseInt(e.target.value, 10) || 0)}
                    style={{
                      width: '30px',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--glass-border)',
                      color: 'white',
                      textAlign: 'center',
                      fontSize: '0.8rem',
                    }}
                    disabled={isRunning}
                  />
                  <span style={{ fontSize: '0.68rem', color: 'var(--accent)', fontWeight: 700 }}>sec</span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '3px',
                    background: 'rgba(0,0,0,0.3)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                  }}
                  title="Set Break Minutes"
                >
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Brk</span>
                  <input
                    type="number"
                    min="1"
                    value={breakDuration}
                    onChange={e => handleBreakChange(parseInt(e.target.value, 10) || 1)}
                    style={{
                      width: '28px',
                      background: 'transparent',
                      border: 'none',
                      borderBottom: '1px solid var(--glass-border)',
                      color: 'white',
                      textAlign: 'center',
                      fontSize: '0.8rem',
                    }}
                    disabled={isRunning}
                  />
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>m</span>
                </div>
              </div>
            </div>

            {isEditingTimer ? (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '8px',
                  background: 'rgba(0,0,0,0.28)',
                  padding: '12px',
                  borderRadius: '14px',
                  border: '1px solid var(--primary)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <input
                      type="number"
                      min="0"
                      value={editMinsInput}
                      onChange={e => setEditMinsInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleTimerSubmit()}
                      autoFocus
                      style={{
                        fontSize: '2.4rem',
                        fontWeight: 800,
                        textAlign: 'center',
                        fontFamily: 'monospace',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '8px',
                        color: 'white',
                        width: '85px',
                      }}
                    />
                    <span style={{ fontSize: '0.68rem', color: 'var(--accent)', fontWeight: 700, marginTop: '3px' }}>
                      MINUTES
                    </span>
                  </div>
                  <span style={{ fontSize: '2.2rem', fontWeight: 800 }}>:</span>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={editSecsInput}
                      onChange={e => setEditSecsInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleTimerSubmit()}
                      style={{
                        fontSize: '2.4rem',
                        fontWeight: 800,
                        textAlign: 'center',
                        fontFamily: 'monospace',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px solid var(--glass-border)',
                        borderRadius: '8px',
                        color: 'white',
                        width: '85px',
                      }}
                    />
                    <span style={{ fontSize: '0.68rem', color: 'var(--accent)', fontWeight: 700, marginTop: '3px' }}>
                      SECONDS
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <button
                    type="button"
                    className="theme-chip"
                    style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                    onClick={() => handleQuickTimerSet(0, 5)}
                  >
                    ⚡ 5 sec
                  </button>
                  <button
                    type="button"
                    className="theme-chip"
                    style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                    onClick={() => handleQuickTimerSet(1, 0)}
                  >
                    1 min
                  </button>
                  <button
                    type="button"
                    className="theme-chip"
                    style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
                    onClick={() => handleQuickTimerSet(25, 0)}
                  >
                    25 min
                  </button>
                  <button
                    type="button"
                    style={{ padding: '0.3rem 0.85rem', fontSize: '0.76rem' }}
                    onClick={handleTimerSubmit}
                  >
                    ✓ Set Timer
                  </button>
                </div>
              </div>
            ) : (
              <div
                onClick={handleTimerClick}
                style={{
                  textAlign: 'center',
                  cursor: isRunning ? 'default' : 'pointer',
                }}
                title={isRunning ? '' : 'Click to edit Minutes & Seconds (e.g. 5 sec)'}
              >
                <div
                  style={{
                    fontSize: '4.4rem',
                    fontWeight: 800,
                    margin: 0,
                    fontFamily: 'monospace',
                    textShadow: '0 0 30px var(--primary-glow)',
                    color: 'white',
                    letterSpacing: '-2px',
                    lineHeight: 1,
                  }}
                >
                  {mins}:{secs}
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'center',
                    gap: '3.2rem',
                    fontSize: '0.65rem',
                    fontWeight: 700,
                    color: 'var(--text-muted)',
                    letterSpacing: '1.5px',
                    marginTop: '4px',
                  }}
                >
                  <span>MINUTES</span>
                  <span>SECONDS</span>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button style={{ flex: 1 }} onClick={toggleTimer}>
                {isRunning ? 'Pause' : 'Start Focus'}
              </button>
              <button
                className="outline"
                onClick={() => switchMode(mode === 'Work' ? 'Break' : 'Work')}
              >
                {mode === 'Work' ? 'Break' : 'Work'}
              </button>
            </div>

            {/* 1-Click Pomodoro Presets & Auto-Start Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                flexWrap: 'wrap',
              }}
            >
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {[
                  { label: '25/5', w: 25, b: 5 },
                  { label: '50/10', w: 50, b: 10 },
                  { label: '90/20', w: 90, b: 20 },
                ].map(p => (
                  <button
                    key={p.label}
                    type="button"
                    className={`theme-chip ${workDuration === p.w && breakDuration === p.b && workSecondsExtra === 0 ? 'selected' : ''}`}
                    style={{ fontSize: '0.68rem', padding: '0.2rem 0.55rem' }}
                    onClick={() => handleApplyPomodoroPreset(p.w, p.b)}
                    title={`Set ${p.w} min Focus / ${p.b} min Break`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.7rem',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  userSelect: 'none',
                }}
                title="Automatically start the next Work/Break round when timer hits 00:00"
              >
                <input
                  type="checkbox"
                  checked={autoStartNext}
                  onChange={e => {
                    setAutoStartNext(e.target.checked);
                    localStorage.setItem('pomodoro-auto-start', String(e.target.checked));
                  }}
                  style={{ accentColor: 'var(--primary)' }}
                />
                Auto-next
              </label>
            </div>

            <div style={{ height: '1px', background: 'var(--glass-border)', margin: '0.2rem 0' }} />
              </>
            )}

            {/* Power Level + Progress to 9,000 + Expand & Reset Controls */}
            <div id="tasks-section-anchor" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <div>
                  <h3 style={{ fontSize: isTasksExpanded ? '1.22rem' : '1.05rem' }}>Your Tasks</h3>
                  <div
                    style={{
                      fontSize: '0.82rem',
                      color: powerLevel >= 9000 ? '#fde047' : 'var(--primary)',
                      fontWeight: 800,
                      textShadow: '0 0 10px var(--primary-glow)',
                      marginTop: '2px',
                    }}
                  >
                    {activeTheme.powerLabel}: {powerLevel.toLocaleString()}{' '}
                    <span style={{ fontSize: '0.72rem', opacity: 0.8, fontWeight: 600 }}>
                      (+1,000 / task)
                    </span>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="task-action-btn desktop-expand-btn"
                    onClick={toggleTasksExpanded}
                    aria-pressed={isTasksExpanded}
                    aria-label={isTasksExpanded ? 'Switch back to compact side view' : 'Expand task bar to wide view'}
                    style={{
                      borderColor: isTasksExpanded ? 'var(--accent)' : 'rgba(255,255,255,0.22)',
                      background: isTasksExpanded
                        ? 'rgba(56, 189, 248, 0.22)'
                        : 'rgba(255,255,255,0.06)',
                      color: isTasksExpanded ? '#bae6fd' : '#e2e8f0',
                      fontWeight: 700,
                    }}
                    title={
                      isTasksExpanded
                        ? 'Return to compact side-panel view (Esc)'
                        : 'Expand Task Bar to wide full-text view'
                    }
                  >
                    {isTasksExpanded ? '⤡ Compact' : '⤢ Expand'}
                  </button>
                  <button
                    type="button"
                    className="task-action-btn"
                    onClick={toggleTasksPrivacy}
                    aria-pressed={isTasksPrivate}
                    style={{
                      borderColor: isTasksPrivate ? '#f59e0b' : 'rgba(255,255,255,0.2)',
                      background: isTasksPrivate ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255,255,255,0.06)',
                      color: isTasksPrivate ? '#fde047' : '#e2e8f0',
                      fontWeight: 700,
                    }}
                    title={isTasksPrivate ? 'Show your written tasks' : 'Blur/hide your written tasks for privacy'}
                  >
                    {isTasksPrivate ? '🙈 Private' : '👁️ Hide'}
                  </button>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.84rem', fontWeight: 600 }}>
                    {completedCount}/{tasks.length} done
                  </span>
                </div>
              </div>

              {/* 9,000 Milestone Progress Bar */}
              <div>
                <div className="power-bar-track" title={`${powerLevel.toLocaleString()} / 9,000`}>
                  <div className="power-bar-fill" style={{ width: `${progressTo9000}%` }} />
                </div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginTop: '6px',
                    gap: '6px',
                  }}
                >
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {powerLevel >= 9000
                      ? '💥 OVER 9,000 ACHIEVED!'
                      : `${Math.max(0, 9000 - powerLevel).toLocaleString()} to 9,000 Milestone`}
                  </span>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      className="danger-btn"
                      onClick={handleResetPowerLevel}
                      disabled={powerLevel === 0}
                      title="Reset Power Level to 0"
                    >
                      ↺ Reset Power
                    </button>
                    <button
                      className="danger-btn"
                      onClick={handleClearAllTasks}
                      disabled={tasks.length === 0}
                      title="Clear all tasks from your list"
                    >
                      🗑️ Clear Tasks
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Privacy Active Banner */}
            {isTasksPrivate && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '0.45rem 0.75rem',
                  borderRadius: '10px',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.45)',
                  color: '#fde68a',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                }}
              >
                <span>🙈 Task Privacy Screen Active — Tasks are blurred</span>
                <button
                  type="button"
                  className="task-action-btn"
                  style={{ borderColor: '#f59e0b', color: '#fde047' }}
                  onClick={toggleTasksPrivacy}
                >
                  Reveal
                </button>
              </div>
            )}

            {/* Zero-Shake Task List (NO in-flow hover inserts above list!) */}
            <ul
              onDragOver={handleDragOverContainer}
              onMouseLeave={() => setHoveredTaskId(null)}
              className={`task-list-scroll ${isTasksPrivate ? 'tasks-privacy-active' : ''} ${
                isTasksExpanded ? 'expanded-list' : ''
              }`}
            >
              {tasks.length === 0 && (
                <li
                  style={{
                    textAlign: 'center',
                    padding: '2rem 1rem',
                    color: 'var(--text-muted)',
                    fontSize: '0.88rem',
                    border: '1px dashed rgba(255,255,255,0.14)',
                    borderRadius: '12px',
                  }}
                >
                  No tasks yet. Add a task below and check it off for <strong>+1,000 Power</strong>!
                </li>
              )}
              {tasks.map((task, index) => {
                const isCopied = copiedTaskId === task.id;

                return (
                  <li
                    key={task.id}
                    className={`task-item ${isTasksExpanded ? 'expanded-task-item' : ''}`}
                    style={{ opacity: task.completed ? 0.65 : 1 }}
                    draggable={!isTasksPrivate}
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={handleDragOver}
                    onDrop={() => handleDrop(index)}
                    onMouseEnter={() => {
                      if (!isTasksPrivate && !isTasksExpanded) setHoveredTaskId(task.id);
                    }}
                  >
                    <span className="task-drag-handle" title="Drag to reorder task">
                      ⋮⋮
                    </span>
                    <input
                      type="checkbox"
                      className="task-checkbox"
                      aria-label={`Mark "${task.text}" as ${task.completed ? 'not done' : 'completed'}`}
                      checked={task.completed}
                      onChange={() => toggleTask(task.id, task.text, task.completed)}
                    />
                    {isTasksExpanded ? (
                      <textarea
                        rows={Math.max(1, Math.min(4, Math.ceil(task.text.length / 58)))}
                        className="task-privacy-text task-expanded-textarea"
                        aria-label="Edit task text"
                        value={task.text}
                        onChange={e => updateTaskText(task.id, e.target.value)}
                        style={{
                          textDecoration: task.completed ? 'line-through' : 'none',
                        }}
                        disabled={task.completed || isTasksPrivate}
                      />
                    ) : (
                      <input
                        type="text"
                        className="task-privacy-text"
                        aria-label="Edit task text"
                        value={task.text}
                        onChange={e => updateTaskText(task.id, e.target.value)}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          background: 'transparent',
                          border: 'none',
                          outline: 'none',
                          color: 'white',
                          textDecoration: task.completed ? 'line-through' : 'none',
                          textOverflow: 'ellipsis',
                          fontSize: '0.92rem',
                          fontFamily: 'inherit',
                          padding: '2px 4px',
                          borderRadius: '6px',
                        }}
                        disabled={task.completed || isTasksPrivate}
                      />
                    )}
                    <button
                      type="button"
                      className="task-action-btn"
                      aria-label={isCopied ? 'Task copied' : 'Copy task text'}
                      onClick={e => handleCopyTask(e, task)}
                      disabled={isTasksPrivate}
                      title="Copy task text to clipboard"
                    >
                      {isCopied ? '✓' : isTasksExpanded ? '📋 Copy' : '📋'}
                    </button>
                    {isTasksExpanded && (
                      <span
                        style={{
                          fontSize: '0.72rem',
                          color: task.completed ? '#4ade80' : 'var(--text-muted)',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        +1,000
                      </span>
                    )}
                    <button
                      type="button"
                      className="outline task-delete-btn"
                      aria-label={`Delete task: ${task.text}`}
                      style={{
                        padding: '4px 8px',
                        fontSize: '0.78rem',
                        background: 'rgba(255,0,0,0.1)',
                        border: 'none',
                        color: '#ff4b4b',
                      }}
                      onClick={() => deleteTask(task.id)}
                      title="Delete task"
                    >
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Live Voice Dictation Banner (with Real-Time Mic Volume Meter & Device Picker) */}
            {(isListening || isTranscribingFallback) && (
              <div
                className="voice-status-banner"
                role="status"
                aria-live="polite"
                style={{ flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                  <span
                    style={{
                      flex: 1,
                      minWidth: 0,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontWeight: 600,
                    }}
                  >
                    {isTranscribingFallback
                      ? voiceStatusText || '🧠 Transcribing your voice...'
                      : voiceStatusText || '🎙️ Listening... Speak your task now'}
                  </span>
                  {isListening && (
                    <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                      <button
                        type="button"
                        className="task-action-btn"
                        onClick={() => stopListening(true, true)}
                        style={{
                          borderColor: '#4ade80',
                          color: '#bbf7d0',
                          background: 'rgba(34, 197, 94, 0.2)',
                          fontWeight: 700,
                        }}
                        title="Stop microphone, finish transcribing, and add task to your list"
                      >
                        ✓ Add Task
                      </button>
                      <button
                        type="button"
                        className="task-action-btn"
                        onClick={() => stopListening(true, false)}
                        style={{ borderColor: '#ef4444', color: '#fecaca' }}
                        title="Stop microphone and keep text in input box to edit"
                      >
                        Stop
                      </button>
                    </div>
                  )}
                </div>

                {/* Live Microphone Volume Meter Bar */}
                {isListening && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '0.68rem',
                      color: '#cbd5e1',
                    }}
                  >
                    <span style={{ whiteSpace: 'nowrap', opacity: 0.9 }}>
                      {micLevel > 8 ? '🔊 Mic Active' : '🔈 Speak up'}
                    </span>
                    <div
                      style={{
                        flex: 1,
                        height: '6px',
                        borderRadius: '999px',
                        background: 'rgba(255, 255, 255, 0.12)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.max(4, micLevel)}%`,
                          height: '100%',
                          borderRadius: '999px',
                          background:
                            micLevel > 15
                              ? 'linear-gradient(90deg, #22c55e, #4ade80)'
                              : 'rgba(248, 113, 113, 0.7)',
                          transition: 'width 0.08s ease-out',
                        }}
                      />
                    </div>
                  </div>
                )}

                {/* Microphone Input Device Selector (when multiple mics exist on PC) */}
                {isListening && audioInputDevices.length > 1 && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.68rem' }}>
                    <span style={{ color: '#cbd5e1', whiteSpace: 'nowrap' }}>🎤 Mic:</span>
                    <select
                      value={selectedMicId}
                      onChange={e => handleMicDeviceChange(e.target.value)}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        background: 'rgba(15, 23, 42, 0.85)',
                        color: '#f8fafc',
                        border: '1px solid rgba(255, 255, 255, 0.2)',
                        borderRadius: '6px',
                        padding: '2px 6px',
                        fontSize: '0.68rem',
                        outline: 'none',
                      }}
                    >
                      {audioInputDevices.map((dev, idx) => (
                        <option key={dev.deviceId || idx} value={dev.deviceId}>
                          {dev.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {/* Voice Dictation Error Banner */}
            {voiceError && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '10px',
                  background: 'rgba(239, 68, 68, 0.16)',
                  border: '1px solid rgba(239, 68, 68, 0.55)',
                  color: '#fca5a5',
                  fontSize: '0.76rem',
                  lineHeight: 1.35,
                }}
              >
                <span style={{ flex: 1 }}>⚠️ {voiceError}</span>
                <button
                  type="button"
                  className="task-action-btn"
                  onClick={() => setVoiceError(null)}
                  style={{ borderColor: '#ef4444', color: '#fecaca' }}
                  title="Dismiss voice error"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Add Task Input Bar */}
            <div style={{ display: 'flex', gap: '8px', marginTop: 'auto' }}>
              <button
                type="button"
                className="outline"
                aria-label={isListening ? 'Stop voice dictation' : 'Speak a task using your microphone'}
                aria-pressed={isListening}
                style={{
                  padding: '0.75rem',
                  background: isListening ? 'rgba(239, 68, 68, 0.25)' : 'transparent',
                  borderColor: isListening ? '#ef4444' : 'var(--primary)',
                }}
                onClick={toggleListening}
                title={isListening ? 'Stop voice dictation' : 'Dictate task with microphone'}
              >
                {isListening ? '🛑' : '🎤'}
              </button>
              <input
                ref={taskInputRef}
                type="text"
                className="input-field"
                aria-label="New task description"
                placeholder="Add a new task (+1,000 Power)..."
                style={{ flex: 1, padding: '0.75rem' }}
                value={newTaskText}
                onChange={e => {
                  const nextVal = e.target.value;
                  setNewTaskText(nextVal);
                  if (isListening || shouldListenRef.current) {
                    committedTextRef.current = nextVal.trim() ? `${nextVal.trim()} ` : '';
                    sessionTranscriptRef.current = '';
                  }
                }}
                onKeyDown={e => e.key === 'Enter' && addTask()}
              />
              <button
                type="button"
                aria-label="Add task"
                style={{ padding: '0.75rem 1.25rem' }}
                onClick={addTask}
              >
                +
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Native-Style Mobile Bottom Navigation Bar (Visible on Phones < 768px) */}
      <nav className="mobile-bottom-nav" aria-label="Mobile Navigation">
        <button
          type="button"
          className={`mobile-nav-item ${mobileTab === 'focus' ? 'active' : ''}`}
          onClick={() => {
            setMobileTab('focus');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <span>⏱️</span>
          <span>Focus</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${mobileTab === 'tasks' ? 'active' : ''}`}
          onClick={() => {
            setMobileTab('tasks');
            setTimeout(() => {
              document
                .getElementById('tasks-section-anchor')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 60);
          }}
        >
          <span>✅</span>
          <span>Tasks ({tasks.filter(t => !t.completed).length})</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${mobileTab === 'coach' ? 'active' : ''}`}
          onClick={() => {
            setMobileTab('coach');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <span>🤖</span>
          <span>AI Coach</span>
        </button>
        <button
          type="button"
          className="mobile-nav-item"
          onClick={() => setShowThemeModal(true)}
        >
          <span>🎨</span>
          <span>Worlds</span>
        </button>
      </nav>

      {/* MODAL 1: Privacy-First Onboarding (Guest Mode OR Optional Email + 1 Free Bonus Paid World!) */}
      {showOnboardingModal && (
        <div className="modal-backdrop">
          <form
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Welcome to Focus Arena"
            onSubmit={handleOnboardingSubmit}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>Welcome to Focus Arena</h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '2px' }}>
                  3D AI Pomodoro Workspace • By {APP_CONFIG.OWNER_NAME}
                </div>
              </div>
              {userProfile && (
                <button
                  type="button"
                  className="outline"
                  style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                  onClick={() => setShowOnboardingModal(false)}
                >
                  ✕
                </button>
              )}
            </div>

            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              <strong>No email required!</strong> Just pick a Username to start immediately. Every new
              user gets <strong>Dragon Ball Super</strong> + <strong>1 Free Bonus Paid World</strong>{' '}
              unlocked forever!
            </p>

            {onboardingError && (
              <div
                style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid #ef4444',
                  color: '#fca5a5',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  fontSize: '0.82rem',
                }}
              >
                {onboardingError}
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#e2e8f0' }}>
                1. Choose Your Username
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g., Isagi11, SaiyanCoder, ShadowMonarch..."
                value={nicknameInput}
                onChange={e => setNicknameInput(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#e2e8f0' }}>
                2. 4-Digit Sync PIN{' '}
                <span style={{ fontWeight: 500, color: '#94a3b8' }}>
                  (Optional — use the same Username + PIN on phone & laptop to sync tasks & streaks!)
                </span>
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={12}
                className="input-field"
                placeholder="Optional: e.g., 4829 (no email needed!)"
                value={syncPinInput}
                onChange={e => setSyncPinInput(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: '#fde047' }}>
                🎁 3. Pick Your 1 FREE Bonus Paid World (Unlocked Forever!)
              </label>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '-4px' }}>
                Dragon Ball Super is always included free — choose 1 additional 4K world below:
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '2px' }}>
                {Object.values(PRESET_THEMES)
                  .filter(p => p.id !== 'dragonball')
                  .map(preset => {
                    const isSelected = onboardingBonusChoice === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`theme-chip ${isSelected ? 'selected' : ''}`}
                        onClick={() => {
                          setOnboardingBonusChoice(preset.id);
                          setThemePromptInput(preset.interestPrompt);
                        }}
                      >
                        {preset.badge}
                      </button>
                    );
                  })}
              </div>
              {PRESET_THEMES[onboardingBonusChoice] && (
                <div
                  style={{
                    marginTop: '4px',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '12px',
                    background: 'rgba(34, 197, 94, 0.1)',
                    border: '1px solid rgba(74, 222, 128, 0.35)',
                    fontSize: '0.78rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    flexWrap: 'wrap',
                  }}
                >
                  <span>
                    🎁 Free Bonus Selected:{' '}
                    <strong style={{ color: '#86efac' }}>
                      {PRESET_THEMES[onboardingBonusChoice].name}
                    </strong>
                  </span>
                  <span style={{ opacity: 0.85, fontSize: '0.72rem' }}>
                    {PRESET_THEMES[onboardingBonusChoice].personas
                      .map(p => p.characterName)
                      .join(', ')}
                  </span>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <button type="submit" style={{ width: '100%', padding: '0.9rem', fontSize: '0.98rem' }}>
                🚀 Claim Free Bonus & Launch{' '}
                {PRESET_THEMES[onboardingBonusChoice]?.name || 'Focus Arena'}
              </button>
              <button
                type="button"
                className="outline"
                style={{ width: '100%', padding: '0.7rem', fontSize: '0.86rem' }}
                onClick={() => completeOnboarding(true)}
              >
                ⚡ Quick Start as Guest (No Email Needed)
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: Theme Prompt & Real-Time AI World Generator */}
      {showThemeModal && (
        <div className="modal-backdrop" onClick={() => setShowThemeModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Choose or Create a World"
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>🎨 AI Theme & World Generator</h2>
              <button
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowThemeModal(false)}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Type <strong>any</strong> anime, show, game, or sport below to switch your 4K
              environment, 3D orb, and AI personas instantly!
            </p>

            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                className="input-field"
                placeholder="Type any interest (e.g. Black Clover, The Last of Us...)"
                value={themePromptInput}
                onChange={e => setThemePromptInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    setShowThemeModal(false);
                    triggerThemeGenerationWithLoading(themePromptInput);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => {
                  setShowThemeModal(false);
                  triggerThemeGenerationWithLoading(themePromptInput);
                }}
              >
                ✨ Generate
              </button>
            </div>

            <div
              style={{
                fontSize: '0.78rem',
                fontWeight: 700,
                color: '#cbd5e1',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '6px',
              }}
            >
              <span>Instant 4K Worlds ({Object.keys(PRESET_THEMES).length} Pre-Built):</span>
              <span style={{ fontSize: '0.72rem', color: isProMember || isOwner ? '#4ade80' : '#fbbf24' }}>
                {isProMember || isOwner
                  ? '💎 Pro Unlocked: All Worlds Active'
                  : claimedBonusThemeId
                  ? `🎁 Free: Dragon Ball + ${PRESET_THEMES[claimedBonusThemeId]?.badge || '1 Bonus'} • Pro ${APP_CONFIG.PRO_PRICE_DISPLAY}`
                  : `🎁 Pick 1 Free Bonus World below! • Pro ${APP_CONFIG.PRO_PRICE_DISPLAY}`}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxHeight: '380px',
                overflowY: 'auto',
                paddingRight: '4px',
              }}
            >
              {Object.values(PRESET_THEMES).map(preset => {
                const isFreeTheme = preset.id === 'dragonball';
                const isBonusTheme = claimedBonusThemeId === preset.id;
                const isLockedForUser = !isThemeUnlockedForUser(preset.id);
                const canClaimBonusHere = !isFreeTheme && !claimedBonusThemeId && !isProMember && !isOwner;
                return (
                  <div
                    key={preset.id}
                    onClick={() => {
                      setShowThemeModal(false);
                      if (canClaimBonusHere) {
                        handleClaimBonusWorld(preset.id);
                      } else {
                        triggerThemeGenerationWithLoading(preset.interestPrompt);
                      }
                    }}
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '14px',
                      background:
                        activeTheme.id === preset.id
                          ? 'rgba(255,255,255,0.12)'
                          : 'rgba(255,255,255,0.04)',
                      border:
                        activeTheme.id === preset.id
                          ? `2px solid ${preset.primary}`
                          : '1px solid rgba(255,255,255,0.1)',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                      opacity: isLockedForUser ? 0.9 : 1,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '0.94rem',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '8px',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span>
                          {preset.badge} — {preset.name}
                        </span>
                        {isFreeTheme ? (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: 'rgba(34,197,94,0.2)',
                              border: '1px solid #4ade80',
                              color: '#86efac',
                              fontWeight: 800,
                            }}
                          >
                            FREE TIER
                          </span>
                        ) : isBonusTheme ? (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: 'rgba(34,197,94,0.22)',
                              border: '1px solid #4ade80',
                              color: '#bbf7d0',
                              fontWeight: 800,
                            }}
                          >
                            🎁 YOUR FREE BONUS
                          </span>
                        ) : canClaimBonusHere ? (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: 'rgba(168,85,247,0.25)',
                              border: '1px solid #c084fc',
                              color: '#e9d5ff',
                              fontWeight: 800,
                            }}
                          >
                            🎁 CLAIM 1 FREE
                          </span>
                        ) : isLockedForUser ? (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: 'rgba(251,191,36,0.2)',
                              border: '1px solid #fbbf24',
                              color: '#fde047',
                              fontWeight: 800,
                            }}
                          >
                            🔒 PRO $1.99
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: '0.65rem',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              background: 'rgba(56,189,248,0.18)',
                              border: '1px solid #38bdf8',
                              color: '#bae6fd',
                              fontWeight: 800,
                            }}
                          >
                            💎 PRO UNLOCKED
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        Orb & Personas: {preset.personas.map(p => p.characterName).join(' • ')}
                      </div>
                    </div>
                    <div
                      style={{
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        background: preset.orbImageUrl
                          ? `url(${preset.orbImageUrl}) center/cover`
                          : `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})`,
                        boxShadow: `0 0 12px ${preset.primary}`,
                        border: `1px solid ${preset.primary}`,
                        flexShrink: 0,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 3: Achievement Queue & Milestones Drawer */}
      {showAchievementsModal && (
        <div className="modal-backdrop" onClick={() => setShowAchievementsModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Power Milestones and Achievements"
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>🏆 Power Milestones & Queue</h2>
              <button
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowAchievementsModal(false)}
              >
                ✕
              </button>
            </div>
            <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Each completed task grants <strong>+1,000 {activeTheme.powerLabel}</strong>. Hit{' '}
              <strong>9,000</strong> to trigger the legendary milestone celebration!
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {activeTheme.milestones.map(m => {
                const unlocked = unlockedAchievementIds.includes(m.id) || powerLevel >= m.threshold;
                return (
                  <div
                    key={m.id}
                    style={{
                      padding: '0.9rem 1rem',
                      borderRadius: '14px',
                      background: unlocked ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.02)',
                      border: unlocked
                        ? m.isMajor
                          ? '2px solid #facc15'
                          : '1px solid var(--primary)'
                        : '1px dashed rgba(255,255,255,0.12)',
                      opacity: unlocked ? 1 : 0.55,
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                    }}
                  >
                    <div style={{ fontSize: '1.8rem' }}>{unlocked ? m.icon : '🔒'}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{m.title}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {m.subtitle}
                      </div>
                    </div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 800,
                        color: unlocked ? '#4ade80' : 'var(--text-muted)',
                      }}
                    >
                      {unlocked ? 'UNLOCKED' : `${m.threshold.toLocaleString()} PWR`}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: Real-Time Active Focus Warriors (Username-Only Live Presence — Zero Emails!) */}
      {showUsersModal && (
        <div className="modal-backdrop" onClick={() => setShowUsersModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Live Online Warriors"
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>🟢 Live Online Warriors ({liveOnlineUsers.length})</h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '2px' }}>
                  {isCloudSyncConfigured()
                    ? '☁️ Live Focus Room — people active right now'
                    : '● Live Focus Session — only showing active people right now'}
                </div>
              </div>
              <button
                type="button"
                className="outline"
                aria-label="Close Live Online Warriors"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowUsersModal(false)}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              Privacy-first live counter — only people currently online appear here, using usernames only (never emails).
            </p>

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                maxHeight: '260px',
                overflowY: 'auto',
              }}
            >
              {liveOnlineUsers.map(u => (
                <div
                  key={u.visitorId}
                  style={{
                    padding: '0.75rem 1rem',
                    borderRadius: '12px',
                    background:
                      u.visitorId === visitorId
                        ? 'rgba(56, 189, 248, 0.12)'
                        : 'rgba(255,255,255,0.05)',
                    border:
                      u.visitorId === visitorId
                        ? '1px solid rgba(56, 189, 248, 0.4)'
                        : '1px solid rgba(255,255,255,0.1)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                  }}
                >
                  <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>
                    👤 {u.username}{' '}
                    {u.visitorId === visitorId && (
                      <span style={{ fontSize: '0.72rem', color: '#38bdf8' }}>(You)</span>
                    )}
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                      World: {u.activeTheme}
                    </div>
                  </div>
                  <span
                    style={{
                      fontSize: '0.74rem',
                      color: u.isFocusing ? '#fde047' : '#4ade80',
                      fontWeight: 700,
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {u.isFocusing ? '⚡ Focusing Now' : '● Online'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Feedback Hub (Opens Built-In Google-Style Survey Form OR Quick 5-Star Box) */}
      {showFeedbackModal && (
        <div className="modal-backdrop" onClick={() => setShowFeedbackModal(false)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>💬 App Feedback</h2>
              <button
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowFeedbackModal(false)}
              >
                ✕
              </button>
            </div>

            {/* Option 1: Open Full Google-Forms-Style Survey */}
            <div
              style={{
                padding: '1rem',
                borderRadius: '14px',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <span style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                📋 Option 1: Full Feedback Survey Form
              </span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Fill out our structured survey form (sent directly to {APP_CONFIG.OWNER_NAME}&apos;s
                Gmail & Admin Inbox).
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowFeedbackModal(false);
                  setShowGoogleSurveyModal(true);
                }}
              >
                📝 Open Full Feedback Form ↗
              </button>
            </div>

            {/* Option 2: Quick 5-Star In-App Rating */}
            <form
              onSubmit={handleFeedbackSubmit}
              style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                ⚡ Option 2: Instant 5-Star Feedback (Sent to {APP_CONFIG.OWNER_NAME}):
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                {[1, 2, 3, 4, 5].map(star => (
                  <button
                    key={star}
                    type="button"
                    className="outline"
                    style={{
                      flex: 1,
                      padding: '0.45rem',
                      background:
                        feedbackRating >= star ? 'rgba(250, 204, 21, 0.2)' : 'rgba(255,255,255,0.03)',
                      borderColor: feedbackRating >= star ? '#facc15' : 'var(--glass-border)',
                    }}
                    onClick={() => setFeedbackRating(star)}
                  >
                    {'⭐'.repeat(star)}
                  </button>
                ))}
              </div>
              <textarea
                className="input-field"
                rows={3}
                placeholder="What themes, personas, or features would you like to see next?"
                value={feedbackMessage}
                onChange={e => setFeedbackMessage(e.target.value)}
                required
              />
              <button type="submit">Send Instant Feedback</button>
              {feedbackSubmitted && (
                <div
                  style={{
                    color: '#4ade80',
                    fontSize: '0.82rem',
                    textAlign: 'center',
                    fontWeight: 700,
                  }}
                >
                  ✓ Sent! Delivered to {APP_CONFIG.OWNER_NAME}&apos;s Admin Inbox & Gmail!
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* MODAL 5B: Built-In Google-Forms-Style Survey Form */}
      {showGoogleSurveyModal && (
        <div className="modal-backdrop" onClick={() => setShowGoogleSurveyModal(false)}>
          <form
            className="modal-card"
            style={{ maxWidth: '560px', borderTop: '6px solid var(--primary)' }}
            onClick={e => e.stopPropagation()}
            onSubmit={handleGoogleSurveySubmit}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>📝 Focus Arena — Official Feedback Form</h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Responses are sent directly to {APP_CONFIG.OWNER_NAME} ({APP_CONFIG.OWNER_EMAIL})
                </div>
              </div>
              <button
                type="button"
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowGoogleSurveyModal(false)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                1. How would you rate Focus Arena overall? *
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {[1, 2, 3, 4, 5].map(num => (
                  <button
                    key={num}
                    type="button"
                    className="outline"
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      background:
                        surveyRating === num ? 'var(--primary)' : 'rgba(255,255,255,0.04)',
                    }}
                    onClick={() => setSurveyRating(num)}
                  >
                    {num} ⭐
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                2. Which 4K Theme World is your favorite so far?
              </label>
              <select
                value={surveyFavTheme}
                onChange={e => setSurveyFavTheme(e.target.value)}
                className="input-field"
                style={{ padding: '0.65rem', background: '#0f172a' }}
              >
                <option value="Dragon Ball Super">🐉 Dragon Ball Super</option>
                <option value="The Walking Dead">🧟 AMC&apos;s The Walking Dead</option>
                <option value="Cyberpunk: Edgerunners">🤖 Cyberpunk: Edgerunners / 2077</option>
                <option value="Naruto / Shinobi">🍥 Shinobi Chakra (Naruto)</option>
                <option value="Dark Fantasy (Elden Ring)">⚔️ Dark Fantasy (Elden Ring)</option>
                <option value="Custom AI Theme">✨ Custom AI Generated Theme</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                3. What new anime, TV show, or game theme should we add next?
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g., Black Clover, The Last of Us, Solo Leveling, Attack on Titan..."
                value={surveyThemeRequest}
                onChange={e => setSurveyThemeRequest(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                4. Any additional thoughts, bug reports, or feature ideas? *
              </label>
              <textarea
                className="input-field"
                rows={3}
                placeholder="Write your feedback here..."
                value={surveyComments}
                onChange={e => setSurveyComments(e.target.value)}
                required
              />
            </div>

            <button type="submit" style={{ width: '100%' }}>
              📨 Submit Feedback Form to {APP_CONFIG.OWNER_NAME}
            </button>
            {surveySubmitted && (
              <div
                style={{
                  color: '#4ade80',
                  fontSize: '0.85rem',
                  fontWeight: 800,
                  textAlign: 'center',
                }}
              >
                ✓ Form submitted! Sent directly to {APP_CONFIG.OWNER_NAME}&apos;s Gmail & Admin Inbox!
              </div>
            )}
          </form>
        </div>
      )}

      {/* MODAL 6: Post-Session Reminder (with Set / Done button!) + Calendar & OneNote Sync */}
      {showReminderSyncModal && (
        <div className="modal-backdrop" onClick={() => setShowReminderSyncModal(false)}>
          <div className="modal-card" onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>⏰ Post-Session Reminder & Sync</h2>
              <button
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowReminderSyncModal(false)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                1. Upcoming Post-Session Reminder (Pops up when timer finishes):
              </label>
              <input
                type="text"
                className="input-field"
                placeholder="e.g., Message recruiter on LinkedIn, Call client, Stretch..."
                value={reminderDraftInput}
                onChange={e => setReminderDraftInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    setSessionReminderText(reminderDraftInput.trim());
                    setReminderConfirmMsg('✓ Reminder Set! It will alert you when the timer finishes.');
                  }
                }}
              />
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  style={{ flex: 1, padding: '0.65rem' }}
                  onClick={() => {
                    setSessionReminderText(reminderDraftInput.trim());
                    setReminderConfirmMsg('✓ Reminder Set! Closing...');
                    setTimeout(() => setShowReminderSyncModal(false), 700);
                  }}
                >
                  ✓ Set Reminder & Done
                </button>
                {sessionReminderText && (
                  <button
                    type="button"
                    className="danger-btn"
                    style={{ padding: '0.65rem 1rem' }}
                    onClick={() => {
                      setSessionReminderText('');
                      setReminderDraftInput('');
                      setReminderConfirmMsg('Reminder cleared.');
                    }}
                  >
                    Clear
                  </button>
                )}
              </div>
              {reminderConfirmMsg && (
                <div style={{ color: '#4ade80', fontSize: '0.8rem', fontWeight: 700 }}>
                  {reminderConfirmMsg}
                </div>
              )}
            </div>

            <div style={{ height: '1px', background: 'var(--glass-border)' }} />

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700 }}>
                2. Calendar & Microsoft OneNote Integration:
              </label>
              <button type="button" onClick={handleGoogleCalendarSync}>
                📅 Add Focus Block & Tasks to Google Calendar ↗
              </button>
              <button type="button" className="outline" onClick={handleDownloadIcsCalendar}>
                📆 Export Session to Outlook / Apple Calendar (.ics)
              </button>
              <button type="button" className="outline" onClick={handleOneNoteSync}>
                📓 Copy Formatted Checklist for Microsoft OneNote / Notion
              </button>
              {syncSuccessMsg && (
                <div
                  style={{
                    color: '#4ade80',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    textAlign: 'center',
                  }}
                >
                  {syncSuccessMsg}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 7: Product Showcase, Creator Branding & Pro Tier ($1.99/mo or $14.99/yr + Verified Stripe) */}
      {showProModal && (
        <div className="modal-backdrop" onClick={() => setShowProModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Focus Arena Pro"
            style={{ maxWidth: '680px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>⚡ Focus Arena Pro</h2>
                <div style={{ fontSize: '0.78rem', color: 'var(--accent)', marginTop: '2px' }}>
                  Unlock all 14+ 4K Worlds, Deep Focus Tools & Priority Upgrades
                </div>
              </div>
              <button
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowProModal(false)}
              >
                ✕
              </button>
            </div>

            {lockedThemeAttempt && !isProMember && !isOwner && (
              <div
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '12px',
                  background: 'rgba(251, 191, 36, 0.14)',
                  border: '1px solid rgba(251, 191, 36, 0.5)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 800, color: '#fde047', fontSize: '0.9rem' }}>
                    🔒 &ldquo;{lockedThemeAttempt?.name || 'Selected World'}&rdquo; is a Pro World
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#e2e8f0', marginTop: '2px' }}>
                    Free includes Dragon Ball Super + 1 Bonus Paid World. Upgrade for just{' '}
                    <strong>{APP_CONFIG.PRO_PRICE_DISPLAY}</strong> (or{' '}
                    <strong>{APP_CONFIG.PRO_ANNUAL_PRICE_DISPLAY}</strong>) to unlock all 14+ worlds!
                  </div>
                </div>
                <button
                  type="button"
                  style={{ padding: '4px 10px', fontSize: '0.72rem', flexShrink: 0 }}
                  onClick={() => setLockedThemeAttempt(null)}
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Billing Cycle Switcher ($1.99/mo vs $14.99/yr Save 37%) */}
            <div style={{ display: 'flex', justifyContent: 'center', gap: '8px' }}>
              <button
                type="button"
                className={`theme-chip ${proBillingCycle === 'monthly' ? 'selected' : ''}`}
                onClick={() => setProBillingCycle('monthly')}
              >
                Monthly ($1.99/mo)
              </button>
              <button
                type="button"
                className={`theme-chip ${proBillingCycle === 'annual' ? 'selected' : ''}`}
                onClick={() => setProBillingCycle('annual')}
              >
                Annual ($14.99/yr • Save 37%)
              </button>
            </div>

            <div className="pricing-grid">
              {/* Free Tier */}
              <div className="pricing-card">
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                  STARTER WARRIOR
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 900 }}>Free</div>
                <ul
                  style={{
                    paddingLeft: '1.1rem',
                    margin: '0.4rem 0',
                    fontSize: '0.8rem',
                    color: '#cbd5e1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <li>
                    <strong>2 Free 4K Worlds Forever</strong>: Dragon Ball Super +{' '}
                    <strong>1 Bonus Paid World</strong> of your choice
                  </li>
                  <li>Smart Pomodoro Timer (25/5, 50/10, 90/20 + Auto-Next)</li>
                  <li>Voice-to-Task Microphone + Instant Focus Sounds</li>
                  <li>Daily Focus Streak & 7-Day Study Stats</li>
                  <li>Private Guest Mode (No Email Needed)</li>
                </ul>
                <button
                  type="button"
                  className="outline"
                  style={{ marginTop: 'auto' }}
                  onClick={() => setShowProModal(false)}
                >
                  Included Free
                </button>
              </div>

              {/* Pro Tier */}
              <div className="pricing-card pro">
                <div style={{ fontSize: '0.75rem', color: '#fde047', fontWeight: 800 }}>
                  ⚡ LEGENDARY PRO TIER {isProMember ? '(UNLOCKED ✓)' : ''}
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 900 }}>
                  {proBillingCycle === 'annual' ? (
                    <>
                      $14.99 <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>/ year</span>
                    </>
                  ) : (
                    <>
                      $1.99 <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>/ month</span>
                    </>
                  )}
                </div>
                <ul
                  style={{
                    paddingLeft: '1.1rem',
                    margin: '0.4rem 0',
                    fontSize: '0.8rem',
                    color: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '6px',
                  }}
                >
                  <li>
                    <strong>All 15+ 4K Worlds & AI World Creator</strong>: Unlimited switching across{' '}
                    <em>
                      Blue Lock, Solo Leveling, Demon Slayer, Jujutsu Kaisen, One Piece, F1, Avengers,
                      The Last of Us, Attack on Titan, Walking Dead, Cyberpunk, Naruto, Black Clover,
                      Dark Fantasy
                    </em>{' '}
                    & custom worlds!
                  </li>
                  <li>Spotify & Apple Music Player + Built-In Focus Sounds</li>
                  <li>Microsoft OneNote & Calendar Sync</li>
                  <li>PRO Golden Badge & Priority New Worlds</li>
                </ul>

                {isProMember ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: 'auto' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setShowProModal(false);
                        setShowThemeModal(true);
                      }}
                    >
                      ✨ Open All 14+ 4K Worlds (Pro Active)
                    </button>
                    {!isOwner && (
                      <button
                        type="button"
                        className="outline"
                        style={{ fontSize: '0.76rem', padding: '0.45rem' }}
                        onClick={handleOpenBillingPortal}
                      >
                        Manage / Cancel Subscription
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={stripeCheckoutLoading}
                    style={{ marginTop: 'auto' }}
                    onClick={() => handleStripeCheckout(proBillingCycle)}
                  >
                    {stripeCheckoutLoading
                      ? '⏳ Opening Secure Stripe Checkout...'
                      : proBillingCycle === 'annual'
                      ? '💳 Unlock Pro ($14.99/yr) via Stripe ↗'
                      : '💳 Unlock Pro ($1.99/mo) via Stripe ↗'}
                  </button>
                )}
              </div>
            </div>

            {stripeStatusNotice && (
              <div
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '10px',
                  background: 'rgba(56, 189, 248, 0.14)',
                  border: '1px solid rgba(56, 189, 248, 0.45)',
                  color: '#bae6fd',
                  fontSize: '0.78rem',
                }}
              >
                ℹ️ {stripeStatusNotice}
              </div>
            )}

            {/* Trust & Security Bar for Buyers */}
            <div
              style={{
                textAlign: 'center',
                fontSize: '0.76rem',
                color: '#e2e8f0',
                padding: '0.6rem 0.8rem',
                borderRadius: '10px',
                background: 'rgba(34, 197, 94, 0.08)',
                border: '1px solid rgba(74, 222, 128, 0.25)',
              }}
            >
              🔒 <strong>Secured by Stripe</strong> • Supports Apple Pay, Google Pay & Cards • Cancel
              anytime in 1 click • 7-Day No-Questions Refund Guarantee
            </div>

            <div
              style={{
                padding: '0.8rem 1rem',
                borderRadius: '12px',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.1)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '8px',
                fontSize: '0.78rem',
              }}
            >
              <span>
                Created by <strong>{APP_CONFIG.OWNER_NAME}</strong>
              </span>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                <button
                  type="button"
                  className="footer-link-btn"
                  style={{ textDecoration: 'underline' }}
                  onClick={() => setShowLegalModal('refund')}
                >
                  Refund Policy
                </button>
                <button
                  type="button"
                  className="footer-link-btn"
                  style={{ textDecoration: 'underline' }}
                  onClick={() => setShowLegalModal('privacy')}
                >
                  Privacy
                </button>
                <a
                  href={APP_CONFIG.OWNER_LINKEDIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'none' }}
                >
                  LinkedIn ↗
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 8: Owner-Only Admin Inbox & Private Creator Integrations Setup */}
      {isOwner && showAdminInboxModal && (
        <div className="modal-backdrop" onClick={() => setShowAdminInboxModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Owner Admin Panel"
            style={{ maxWidth: '620px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>👑 Owner Admin Panel</h2>
                <div style={{ fontSize: '0.75rem', color: '#fde047', marginTop: '2px' }}>
                  Private to {APP_CONFIG.OWNER_NAME} ({APP_CONFIG.OWNER_EMAIL}) — never shown to regular users
                </div>
              </div>
              <button
                type="button"
                className="outline"
                aria-label="Close Owner Admin Panel"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowAdminInboxModal(false)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className={`theme-chip ${adminInboxTab === 'inbox' ? 'selected' : ''}`}
                onClick={() => setAdminInboxTab('inbox')}
              >
                🔔 Feedback Inbox ({adminNotifications.length})
              </button>
              <button
                type="button"
                className={`theme-chip ${adminInboxTab === 'setup' ? 'selected' : ''}`}
                onClick={() => setAdminInboxTab('setup')}
              >
                ⚙️ Creator Integrations
              </button>
            </div>

            {adminInboxTab === 'inbox' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Feedback & survey responses appear here and forward to <strong>{APP_CONFIG.OWNER_EMAIL}</strong>.
                  </p>
                  <button
                    type="button"
                    className="outline"
                    style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem' }}
                    onClick={handleExportUsersCsv}
                  >
                    📥 Export Users CSV
                  </button>
                </div>

                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    maxHeight: '340px',
                    overflowY: 'auto',
                  }}
                >
                  {adminNotifications.length === 0 ? (
                    <div
                      style={{
                        padding: '2rem',
                        textAlign: 'center',
                        color: 'var(--text-muted)',
                        border: '1px dashed rgba(255,255,255,0.15)',
                        borderRadius: '12px',
                        fontSize: '0.85rem',
                      }}
                    >
                      No notifications yet. Test submitting a 5-star rating or survey form to see it pop up here!
                    </div>
                  ) : (
                    adminNotifications.map(item => (
                      <div
                        key={item.id}
                        style={{
                          padding: '0.9rem 1rem',
                          borderRadius: '14px',
                          background: 'rgba(255,255,255,0.06)',
                          border:
                            item.type === 'new_user'
                              ? '1px solid rgba(56, 189, 248, 0.4)'
                              : '1px solid rgba(250, 204, 21, 0.45)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '4px',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.88rem' }}>
                            {item.type === 'new_user'
                              ? `🚀 New User: ${item.nickname}`
                              : item.type === 'survey'
                              ? `📋 Survey (${item.rating}⭐): ${item.nickname}`
                              : `⭐ Instant Feedback (${item.rating}⭐): ${item.nickname}`}
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                            {item.createdAt}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent)' }}>
                          ✉️ {item.gmail}
                          {item.favoriteTheme ? ` • Fav Theme: ${item.favoriteTheme}` : ''}
                        </div>
                        <div style={{ fontSize: '0.85rem', color: '#f8fafc', marginTop: '4px' }}>
                          {item.message}
                        </div>
                        {item.featureRequest && (
                          <div style={{ fontSize: '0.78rem', color: '#fde047' }}>
                            Requested Theme/Feature: {item.featureRequest}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '420px', overflowY: 'auto', paddingRight: '4px' }}>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.45 }}>
                  Configure these <strong>once</strong> as the app creator (or paste them into{' '}
                  <code>src/config/appConfig.ts</code> so they work for all visitors automatically).
                  Normal users will only ever see simple 1-click buttons!
                </p>

                {/* 1. Spotify 1-Click Login Integration */}
                <div style={{ padding: '0.85rem', borderRadius: '12px', background: 'rgba(29, 185, 84, 0.08)', border: '1px solid rgba(29, 185, 84, 0.35)', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#86efac' }}>
                    🎧 1-Click Spotify Login (For All Users)
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                    Once you add your single Spotify App Client ID (from <code>developer.spotify.com/dashboard</code>), every normal user simply sees a green <strong>&ldquo;Log in with Spotify&rdquo;</strong> button!
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem', color: '#cbd5e1' }}>
                    <span>Redirect URI: <code>{getSpotifyRedirectUri()}</code></span>
                    <button
                      type="button"
                      className="task-action-btn"
                      onClick={() => {
                        navigator.clipboard.writeText(getSpotifyRedirectUri()).then(() => {
                          setCopiedRedirectUri(true);
                          setTimeout(() => setCopiedRedirectUri(false), 2000);
                        });
                      }}
                    >
                      {copiedRedirectUri ? '✓ Copied' : 'Copy'}
                    </button>
                  </div>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Spotify App Client ID (paste once here or in appConfig.ts)"
                    value={spotifyClientId}
                    onChange={e => {
                      setSpotifyClientId(e.target.value);
                      localStorage.setItem('pomodoro-spotify-client-id', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                </div>

                {/* 2. Supabase Cloud Sync & Live Online Counter */}
                <div style={{ padding: '0.85rem', borderRadius: '12px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.35)', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#bae6fd' }}>
                    ☁️ Cloud Sync & Global Online Counter (Supabase Free Tier)
                  </div>
                  <input
                    type="url"
                    className="input-field"
                    placeholder="Supabase Project URL (https://xxxx.supabase.co)"
                    value={supabaseUrlInput}
                    onChange={e => {
                      setSupabaseUrlInput(e.target.value);
                      localStorage.setItem('pomodoro-supabase-url', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                  <input
                    type="password"
                    className="input-field"
                    placeholder="Supabase Public Anon Key"
                    value={supabaseAnonInput}
                    onChange={e => {
                      setSupabaseAnonInput(e.target.value);
                      localStorage.setItem('pomodoro-supabase-anon-key', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                </div>

                {/* 3. Stripe Pro Checkout Links */}
                <div style={{ padding: '0.85rem', borderRadius: '12px', background: 'rgba(250, 204, 21, 0.08)', border: '1px solid rgba(250, 204, 21, 0.35)', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fef08a' }}>
                    💳 Stripe Pro Payment Links ($1.99/mo & $14.99/yr)
                  </div>
                  <input
                    type="url"
                    className="input-field"
                    placeholder="Monthly $1.99/mo Stripe Link (https://buy.stripe.com/...)"
                    value={stripeCheckoutUrl}
                    onChange={e => {
                      setStripeCheckoutUrl(e.target.value);
                      localStorage.setItem('pomodoro-stripe-url', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                  <input
                    type="url"
                    className="input-field"
                    placeholder="Annual $14.99/yr Stripe Link (https://buy.stripe.com/...)"
                    value={stripeAnnualUrl}
                    onChange={e => {
                      setStripeAnnualUrl(e.target.value);
                      localStorage.setItem('pomodoro-stripe-annual-url', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                  <input
                    type="url"
                    className="input-field"
                    placeholder="Optional Stripe Customer Portal Link"
                    value={stripePortalUrl}
                    onChange={e => {
                      setStripePortalUrl(e.target.value);
                      localStorage.setItem('pomodoro-stripe-portal-url', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                  <input
                    type="url"
                    className="input-field"
                    placeholder="Optional Google Apps Script Activity Webhook URL"
                    value={webhookUrl}
                    onChange={e => {
                      setWebhookUrl(e.target.value);
                      localStorage.setItem('pomodoro-webhook-url', e.target.value);
                    }}
                    style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 9: Account, Accessibility (Easy View), Phone Sync & Sign Out */}
      {showAccountModal && (
        <div className="modal-backdrop" onClick={() => setShowAccountModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Account, Sync and Accessibility Settings"
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>👤 Account &amp; Easy View</h2>
                <div style={{ fontSize: '0.76rem', color: 'var(--accent)', marginTop: '2px' }}>
                  {isOwner
                    ? '👑 Creator Account'
                    : isProMember
                    ? '💎 Pro Member'
                    : userProfile?.gmail
                    ? '🆓 Free Account'
                    : '⚡ Private Guest Mode (No Email Needed)'}
                </div>
              </div>
              <button
                type="button"
                className="outline"
                aria-label="Close Account settings"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowAccountModal(false)}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '14px',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.12)',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                fontSize: '0.84rem',
              }}
            >
              <div>
                <strong>Name:</strong> {userProfile?.nickname || assistantName}
              </div>
              <div>
                <strong>Unlocked Free Worlds:</strong> Dragon Ball Super
                {claimedBonusThemeId && PRESET_THEMES[claimedBonusThemeId]
                  ? ` + 🎁 ${PRESET_THEMES[claimedBonusThemeId].name}`
                  : ' + 1 Free Bonus World waiting to claim!'}
              </div>
            </div>

            {/* High-Accessibility Display & Comfort Controls */}
            <div
              style={{
                padding: '0.85rem 0.95rem',
                borderRadius: '14px',
                background: 'rgba(168, 85, 247, 0.08)',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#f8fafc' }}>
                ♿ Easy Reading &amp; Accessibility
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`theme-chip ${a11yLargeText ? 'selected' : ''}`}
                  aria-pressed={a11yLargeText}
                  onClick={() => setA11yLargeText(prev => !prev)}
                  style={{ flex: 1, minWidth: '125px', padding: '0.52rem 0.7rem', fontSize: '0.78rem' }}
                >
                  {a11yLargeText ? '✓ Larger Text' : 'Aa+ Larger Text'}
                </button>
                <button
                  type="button"
                  className={`theme-chip ${a11yHighContrast ? 'selected' : ''}`}
                  aria-pressed={a11yHighContrast}
                  onClick={() => setA11yHighContrast(prev => !prev)}
                  style={{ flex: 1, minWidth: '125px', padding: '0.52rem 0.7rem', fontSize: '0.78rem' }}
                >
                  {a11yHighContrast ? '✓ High Contrast' : '◐ High Contrast'}
                </button>
                <button
                  type="button"
                  className={`theme-chip ${a11yReduceMotion ? 'selected' : ''}`}
                  aria-pressed={a11yReduceMotion}
                  onClick={() => setA11yReduceMotion(prev => !prev)}
                  style={{ flex: 1, minWidth: '125px', padding: '0.52rem 0.7rem', fontSize: '0.78rem' }}
                >
                  {a11yReduceMotion ? '✓ Calm Motion' : '⏸️ Reduce Motion'}
                </button>
              </div>
            </div>

            <form
              onSubmit={async e => {
                e.preventDefault();
                const cleanNick = nicknameInput.trim() || userProfile?.nickname || 'FocusWarrior';
                const cleanPin = syncPinInput.trim();
                const cleanEmail = gmailInput.trim().toLowerCase();
                if (cleanEmail && !cleanEmail.includes('@')) return;

                let nextKey = accountSyncKey;
                if (cleanPin && cleanPin.length >= 4) {
                  nextKey = await deriveSyncAccountKey(cleanNick, cleanPin);
                  setAccountSyncKey(nextKey);
                  localStorage.setItem('pomodoro-sync-account-key', nextKey);
                }

                const updated: UserProfile = {
                  nickname: cleanNick,
                  gmail: cleanEmail,
                  visitorId,
                  isGuest: !cleanPin && !cleanEmail,
                  syncPin: cleanPin || userProfile?.syncPin,
                  accountKey: nextKey || undefined,
                  claimedBonusThemeId,
                  interestPrompt: userProfile?.interestPrompt || activeTheme.interestPrompt,
                  joinedAt: userProfile?.joinedAt || new Date().toISOString(),
                  lastActive: new Date().toISOString(),
                };
                setUserProfile(updated);
                localStorage.setItem('pomodoro-user-profile', JSON.stringify(updated));
                setAssistantName(cleanNick.toUpperCase());

                if (nextKey && isCloudSyncConfigured()) {
                  const cloud = await pullCloudProfileSnapshot(nextKey);
                  if (cloud && (cloud.tasks.length > 0 || cloud.powerLevel > powerLevel)) {
                    applySyncedSnapshot(cloud, `☁️ Synced ${cleanNick}'s tasks & streak!`);
                  } else {
                    await pushCloudProfileSnapshot(nextKey, {
                      ...buildCurrentSyncSnapshot(),
                      username: cleanNick,
                    });
                    setWelcomeThemeBanner(`☁️ Saved & synced for ${cleanNick}!`);
                    setTimeout(() => setWelcomeThemeBanner(null), 3500);
                  }
                } else {
                  setWelcomeThemeBanner(`✓ Profile saved as ${cleanNick}!`);
                  setTimeout(() => setWelcomeThemeBanner(null), 3500);
                }
                setShowAccountModal(false);
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}
            >
              <label htmlFor="account-username" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#f8fafc' }}>
                Your Name &amp; Optional 4-Digit Sync PIN (No Email Needed):
              </label>
              <input
                id="account-username"
                type="text"
                className="input-field"
                placeholder="Your Name or Username (e.g., Isagi11)"
                value={nicknameInput}
                onChange={e => setNicknameInput(e.target.value)}
              />
              <input
                type="password"
                inputMode="numeric"
                maxLength={12}
                aria-label="Optional 4-digit PIN for syncing across devices"
                className="input-field"
                placeholder="Optional 4-Digit PIN (use same Name + PIN on phone)"
                value={syncPinInput}
                onChange={e => setSyncPinInput(e.target.value)}
              />
              <input
                type="email"
                aria-label="Optional email address"
                className="input-field"
                placeholder="Optional Email (only needed for Pro receipts)"
                value={gmailInput}
                onChange={e => setGmailInput(e.target.value)}
              />
              <button type="submit">✓ Save Changes</button>
            </form>

            {/* Effortless 1-Tap Phone / Tablet Sync Box */}
            <div
              style={{
                padding: '0.85rem 0.95rem',
                borderRadius: '14px',
                background: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#bae6fd' }}>
                  📲 Move Your Tasks &amp; Streak to Another Device
                </span>
                {isCloudSyncConfigured() && (
                  <span style={{ fontSize: '0.7rem', color: '#4ade80', fontWeight: 700 }}>
                    {cloudSyncStatus === 'syncing' ? '⏳ Syncing...' : '● Auto-Sync ON'}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.76rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                Tap below to send yourself a magic link (via text, WhatsApp, or email). Open that link on your phone or tablet and all your tasks &amp; streaks appear instantly!
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  style={{ flex: 1, fontSize: '0.8rem', padding: '0.58rem 0.85rem' }}
                  onClick={async () => {
                    const code = encodePortableSyncCode(buildCurrentSyncSnapshot());
                    const syncUrl = `${window.location.origin}${window.location.pathname}?sync=${encodeURIComponent(code)}`;
                    if (typeof navigator !== 'undefined' && navigator.share) {
                      try {
                        await navigator.share({
                          title: 'My Focus Arena Progress',
                          text: 'Open this link on your phone or tablet to load your Focus Arena tasks & streak:',
                          url: syncUrl,
                        });
                        setPortableSyncFeedback('✓ Magic link shared! Open it on your other device.');
                        setTimeout(() => setPortableSyncFeedback(''), 5000);
                        return;
                      } catch {
                        // User cancelled share sheet or unsupported — fall through to copy
                      }
                    }
                    navigator.clipboard
                      .writeText(syncUrl)
                      .then(() => {
                        setPortableSyncFeedback(
                          '✓ Magic Link copied! Send it to your phone (text, WhatsApp, or email) and tap it.'
                        );
                        setTimeout(() => setPortableSyncFeedback(''), 5500);
                      })
                      .catch(() => {
                        setPortableSyncFeedback('Please tap again to copy your Magic Link.');
                      });
                  }}
                >
                  📲 Send Progress to Phone / Tablet
                </button>
              </div>

              <button
                type="button"
                className="footer-link-btn"
                style={{ alignSelf: 'flex-start', fontSize: '0.75rem', color: '#7dd3fc', textDecoration: 'underline' }}
                onClick={() => setShowManualTransferInput(prev => !prev)}
              >
                {showManualTransferInput ? 'Hide paste box ▴' : 'Have a link from another device? Paste it here ▾'}
              </button>

              {showManualTransferInput && (
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    className="input-field"
                    aria-label="Paste your Magic Link from another device"
                    placeholder="Paste your Magic Link here..."
                    value={portableSyncCodeInput}
                    onChange={e => setPortableSyncCodeInput(e.target.value)}
                    style={{ padding: '0.45rem 0.7rem', fontSize: '0.78rem', flex: 1 }}
                  />
                  <button
                    type="button"
                    style={{ padding: '0.45rem 0.85rem', fontSize: '0.78rem' }}
                    onClick={() => {
                      const decoded = decodePortableSyncCode(portableSyncCodeInput);
                      if (!decoded) {
                        setPortableSyncFeedback('⚠️ That link does not look right. Try copying a fresh Magic Link from your other device.');
                        return;
                      }
                      applySyncedSnapshot(decoded, `☁️ Loaded ${decoded.tasks.length} tasks & streak!`);
                      setPortableSyncCodeInput('');
                      setShowManualTransferInput(false);
                      setPortableSyncFeedback('✓ All tasks, streak & badges loaded!');
                      setTimeout(() => setPortableSyncFeedback(''), 4000);
                    }}
                  >
                    Load
                  </button>
                </div>
              )}

              {portableSyncFeedback && (
                <div role="status" aria-live="polite" style={{ fontSize: '0.75rem', color: '#86efac', fontWeight: 600 }}>
                  {portableSyncFeedback}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {!isProMember ? (
                <button
                  type="button"
                  style={{ flex: 1 }}
                  onClick={() => {
                    setShowAccountModal(false);
                    setShowProModal(true);
                  }}
                >
                  💎 Upgrade to Pro ({APP_CONFIG.PRO_PRICE_DISPLAY})
                </button>
              ) : (
                !isOwner && (
                  <button
                    type="button"
                    className="outline"
                    style={{ flex: 1 }}
                    onClick={handleOpenBillingPortal}
                  >
                    💳 Manage Subscription
                  </button>
                )
              )}
              <button
                type="button"
                className="outline"
                style={{
                  flex: 1,
                  borderColor: 'rgba(239, 68, 68, 0.55)',
                  color: '#fca5a5',
                  background: 'rgba(239, 68, 68, 0.1)',
                }}
                onClick={handleSignOut}
              >
                🚪 Sign Out / Switch Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 10: Focus Analytics, Daily Study Streak & 7-Day Activity Chart */}
      {showStatsModal && (
        <div className="modal-backdrop" onClick={() => setShowStatsModal(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Focus Stats and Study Streak"
            style={{ maxWidth: '560px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2>📊 Focus Analytics & Streak</h2>
                <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '2px' }}>
                  Track your daily study momentum & consistency
                </div>
              </div>
              <button
                type="button"
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowStatsModal(false)}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '10px',
              }}
            >
              <div className="pricing-card" style={{ alignItems: 'center', textAlign: 'center' }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#fb923c' }}>
                  🔥 {focusMetrics.streak} {focusMetrics.streak === 1 ? 'Day' : 'Days'}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Study Streak</div>
              </div>
              <div className="pricing-card" style={{ alignItems: 'center', textAlign: 'center' }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#38bdf8' }}>
                  ⏱️ {focusMetrics.todayMinutes}m
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Focused Today</div>
              </div>
              <div className="pricing-card" style={{ alignItems: 'center', textAlign: 'center' }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#4ade80' }}>
                  ✅ {focusMetrics.totalTasksDone}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Tasks Crushed</div>
              </div>
              <div className="pricing-card" style={{ alignItems: 'center', textAlign: 'center' }}>
                <div style={{ fontSize: '1.6rem', fontWeight: 900, color: '#fde047' }}>
                  ⚡ {focusMetrics.totalSessions}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Total Sessions</div>
              </div>
            </div>

            {/* 7-Day Focus Minutes Bar Chart */}
            <div
              style={{
                padding: '1rem',
                borderRadius: '16px',
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '12px', color: '#e2e8f0' }}>
                Last 7 Days Focus Time (Minutes)
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: '8px',
                  height: '110px',
                }}
              >
                {(() => {
                  const maxMins = Math.max(25, ...focusMetrics.last7Days.map(d => d.minutes));
                  return focusMetrics.last7Days.map(day => {
                    const pct = Math.max(6, Math.round((day.minutes / maxMins) * 100));
                    return (
                      <div
                        key={day.date}
                        style={{
                          flex: 1,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: '6px',
                          height: '100%',
                          justifyContent: 'flex-end',
                        }}
                      >
                        <span style={{ fontSize: '0.66rem', color: '#cbd5e1', fontWeight: 700 }}>
                          {day.minutes > 0 ? `${day.minutes}m` : ''}
                        </span>
                        <div
                          style={{
                            width: '100%',
                            maxWidth: '34px',
                            height: `${pct}%`,
                            borderRadius: '8px 8px 4px 4px',
                            background:
                              day.minutes > 0
                                ? 'linear-gradient(180deg, var(--accent), var(--primary))'
                                : 'rgba(255,255,255,0.08)',
                            boxShadow: day.minutes > 0 ? '0 0 12px var(--primary-glow)' : 'none',
                            transition: 'height 0.4s ease',
                          }}
                        />
                        <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {day.label}
                        </span>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 11: Privacy Policy, Terms of Service & Refund Policy (Stripe & Public Trust) */}
      {showLegalModal && (
        <div className="modal-backdrop" onClick={() => setShowLegalModal(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Privacy, Terms, and Refund Policy"
            style={{ maxWidth: '560px' }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>
                {showLegalModal === 'privacy'
                  ? '🔒 Privacy Policy'
                  : showLegalModal === 'terms'
                  ? '📄 Terms of Service'
                  : '💳 Refund & Cancellation Policy'}
              </h2>
              <button
                type="button"
                className="outline"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={() => setShowLegalModal(null)}
              >
                ✕
              </button>
            </div>
            <div style={{ fontSize: '0.84rem', color: '#cbd5e1', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {showLegalModal === 'privacy' && (
                <>
                  <p style={{ margin: 0 }}>
                    <strong>No Email Required:</strong> You can use Focus Arena completely in Guest
                    Mode. Tasks, Power Level, study streaks, and preferences are stored locally in
                    your browser.
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Voice-to-Task Microphone:</strong> Your voice is converted to text
                    privately right on your device — audio is never recorded or stored on our servers.
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>Payments:</strong> All Pro subscriptions are processed securely by{' '}
                    <strong>Stripe</strong>. Focus Arena never sees or stores your credit card
                    number.
                  </p>
                </>
              )}
              {showLegalModal === 'terms' && (
                <>
                  <p style={{ margin: 0 }}>
                    Focus Arena is a personal study and productivity workspace provided on an
                    as-available basis. Free accounts receive Dragon Ball Super plus 1 permanent
                    bonus theme of their choice.
                  </p>
                  <p style={{ margin: 0 }}>
                    Pro subscriptions ({APP_CONFIG.PRO_PRICE_DISPLAY} or{' '}
                    {APP_CONFIG.PRO_ANNUAL_PRICE_DISPLAY}) unlock all themes and productivity docks
                    and renew automatically until cancelled.
                  </p>
                </>
              )}
              {showLegalModal === 'refund' && (
                <>
                  <p style={{ margin: 0 }}>
                    <strong>Cancel Anytime in 1 Click:</strong> Cancel your Pro subscription at any
                    time via the Stripe Billing Portal in your Account menu — no lock-in and no
                    cancellation fees.
                  </p>
                  <p style={{ margin: 0 }}>
                    <strong>7-Day Happiness Guarantee:</strong> Not satisfied within 7 days of
                    subscribing? Email <strong>{APP_CONFIG.OWNER_EMAIL}</strong> with your Stripe
                    receipt for a full, no-questions-asked refund.
                  </p>
                </>
              )}
            </div>
            <button type="button" onClick={() => setShowLegalModal(null)}>
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
