import React, { useState, useEffect, useRef, useMemo, useCallback, Suspense } from 'react';
import {
  askGemini,
  buildDynamicPersonaGreeting,
} from './services/gemini';
import {
  AppTheme,
  AchievementMilestone,
  PRESET_THEMES,
  resolveEffectiveTheme,
  resolveThemeFromPrompt,
} from './themes/themeEngine';
import { APP_CONFIG } from './config/appConfig';
import { getOrCreateVisitorId, trackAnonymousEvent } from './services/analytics';
import {
  buildStripePaymentLinkUrl,
  resolveBackendOrigin,
  resolvePaymentEndpoint,
  restoreProSubscriptionByEmail,
  verifyStripeCheckoutSession,
} from './services/payments';
import {
  buildOwnerMailtoHref,
  deliverFeedbackSubmission,
  extractValidEmail,
  markOwnerInboxReadRemote,
  mergeAdminNotifications,
  syncOwnerInboxFromRemote,
  type FeedbackDeliveryResult,
} from './services/feedback';
import { soundscapeEngine, SoundscapeType } from './services/soundscapes';
import {
  SpotifyLivePlayback,
  startSpotifyPkceLogin,
  handleSpotifyOAuthCallback,
  isSpotifyAccountConnected,
  disconnectSpotifyAccount,
  fetchExternalSpotifyPlayback,
  controlExternalSpotify,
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
  decodePortableSyncCode,
} from './services/cloudSync';
import type {
  AdminNotification,
  ChatTurn,
  FocusDayLog,
  FocusMetrics,
  MusicPreset,
  Task,
  TaskPriority,
  UndoTaskPayload,
  UserProfile,
} from './types/app';
import {
  addSubtaskItem,
  createId,
  cycleTaskPriority,
  deleteSubtaskItem,
  incrementTaskPomodoros,
  matchGlobalShortcut,
  normalizeTasks,
  reorderTasks,
  resolveValidActiveTaskId,
  restoreUndoTasks,
  setTaskPriority,
  sortTasksByPriority,
  toggleSubtaskItem,
  updateSubtaskText,
} from './utils/taskHelpers';
import {
  getSpotifyUriFromUrl,
  MUSIC_PRESETS,
  playSound,
} from './utils/soundEffects';
import TopNavBar from './components/TopNavBar';
import MusicDock from './components/MusicDock';
import AiCoachPanel from './components/AiCoachPanel';
import PomodoroTimer, { PomodoroTimerHandle } from './components/PomodoroTimer';
import TaskWorkspace from './components/TaskWorkspace';
import UndoToast from './components/UndoToast';
import OnboardingModal from './components/modals/OnboardingModal';
import ThemeModal from './components/modals/ThemeModal';
import ProModal from './components/modals/ProModal';
import AdminInboxModal from './components/modals/AdminInboxModal';
import AccountModal from './components/modals/AccountModal';
import {
  AchievementsModal,
  FeedbackModals,
  LegalModal,
  ReminderSyncModal,
  ShortcutsModal,
  StatsModal,
  UsersModal,
  type FeedbackBannerStatus,
} from './components/modals/CommunityModals';
import './index.css';

// Code-split heavy Three.js / WebGL 3D Core so initial mobile & desktop UI loads instantaneously
const AvatarCanvas = React.lazy(() => import('./components/AvatarCanvas'));

const UNDO_TIMEOUT_MS = 5000;

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatChatTime(): string {
  return new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function App() {
  // 1. User Profile & Registry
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

  const isOwner =
    userProfile?.gmail?.trim().toLowerCase() === APP_CONFIG.OWNER_EMAIL.toLowerCase();

  // Admin Notifications Inbox (Owner-Only)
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

  // Accessibility & Visual Comfort Preferences (Easy View)
  const [a11yLargeText, setA11yLargeText] = useState<boolean>(
    () => localStorage.getItem('pomodoro-a11y-large-text') === 'true'
  );
  const [a11yHighContrast, setA11yHighContrast] = useState<boolean>(
    () => localStorage.getItem('pomodoro-a11y-high-contrast') === 'true'
  );
  const [a11yReduceMotion, setA11yReduceMotion] = useState<boolean>(() => {
    const saved = localStorage.getItem('pomodoro-a11y-reduce-motion');
    if (saved !== null) return saved === 'true';
    return (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );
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

  const addAdminNotification = useCallback(
    (notif: Omit<AdminNotification, 'id' | 'createdAt' | 'read'> & { id?: string }) => {
      const createdAtIso = notif.createdAtIso || new Date().toISOString();
      const fullNotif: AdminNotification = {
        ...notif,
        id: notif.id || createId('adm'),
        createdAt: new Date(createdAtIso).toLocaleString(),
        createdAtIso,
        read: false,
      };
      setAdminNotifications(prev => {
        const updated = mergeAdminNotifications([fullNotif, ...prev], []);
        localStorage.setItem('pomodoro-admin-notifications', JSON.stringify(updated));
        return updated;
      });
    },
    []
  );

  const unreadAdminCount = adminNotifications.filter(n => !n.read).length;

  // Anonymous Privacy-First Visitor ID
  const visitorId = useMemo(() => getOrCreateVisitorId(), []);

  // Onboarding Form Inputs
  const [showOnboardingModal, setShowOnboardingModal] = useState<boolean>(() => !userProfile);
  const [nicknameInput, setNicknameInput] = useState(userProfile?.nickname || '');
  const [gmailInput, setGmailInput] = useState(userProfile?.gmail || '');
  const [themePromptInput, setThemePromptInput] = useState(
    userProfile?.interestPrompt || localStorage.getItem('pomodoro-theme-prompt') || 'Dragon Ball'
  );
  const [onboardingError, setOnboardingError] = useState('');

  // 1 Free Bonus Paid Theme Selection
  const [claimedBonusThemeId, setClaimedBonusThemeId] = useState<string | null>(
    () => userProfile?.claimedBonusThemeId || localStorage.getItem('pomodoro-bonus-theme-id') || null
  );
  const [onboardingBonusChoice, setOnboardingBonusChoice] = useState<string>(
    () =>
      userProfile?.claimedBonusThemeId ||
      localStorage.getItem('pomodoro-bonus-theme-id') ||
      'bluelock'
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
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showLegalModal, setShowLegalModal] = useState<null | 'privacy' | 'terms' | 'refund'>(null);

  // Mobile Bottom Tab Navigation (< 768px)
  const [mobileTab, setMobileTab] = useState<'focus' | 'tasks' | 'coach'>('focus');

  // Native Web Audio Ambient Focus Soundscapes
  const [activeSoundscape, setActiveSoundscape] = useState<SoundscapeType>('off');
  const [soundscapeVolume, setSoundscapeVolume] = useState<number>(0.38);

  const handleSelectSoundscape = useCallback(
    (type: SoundscapeType) => {
      setActiveSoundscape(prev => {
        const next = prev === type ? 'off' : type;
        soundscapeEngine.setVolume(soundscapeVolume);
        soundscapeEngine.start(next);
        trackAnonymousEvent('soundscape_changed', { soundscape: next });
        return next;
      });
    },
    [soundscapeVolume]
  );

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

  const handleAutoStartChange = useCallback((enabled: boolean) => {
    setAutoStartNext(enabled);
    localStorage.setItem('pomodoro-auto-start', String(enabled));
  }, []);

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

  const logFocusActivity = useCallback(
    (deltaMinutes: number, deltaSessions: number, deltaTasks: number) => {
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
    },
    []
  );

  const focusMetrics: FocusMetrics = useMemo(() => {
    const todayKey = getTodayKey();
    const todayLog = focusHistory.find(d => d.date === todayKey);
    const totalMinutes = focusHistory.reduce((acc, d) => acc + d.minutes, 0);
    const totalSessions = focusHistory.reduce((acc, d) => acc + d.sessions, 0);
    const totalTasksDone = focusHistory.reduce((acc, d) => acc + d.tasksCompleted, 0);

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

  // Per-Email + Visitor Pro Tier Status & Stripe Checkout State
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

  const isThemeUnlockedForUser = useCallback(
    (themeId: string, overrideEmail?: string, overrideBonusId?: string | null): boolean => {
      if (themeId === 'dragonball') return true;
      const bonusId = overrideBonusId !== undefined ? overrideBonusId : claimedBonusThemeId;
      if (bonusId && themeId === bonusId) return true;
      const checkEmail = (overrideEmail ?? currentGmailLower).trim().toLowerCase();
      if (checkEmail && checkEmail === APP_CONFIG.OWNER_EMAIL.toLowerCase()) return true;
      if (checkEmail && proEmails.includes(checkEmail)) return true;
      if (proVisitorUnlocked) return true;
      return false;
    },
    [claimedBonusThemeId, currentGmailLower, proEmails, proVisitorUnlocked]
  );

  const unlockProForCurrentUser = useCallback(
    (emailToUnlock?: string) => {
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
    },
    [currentGmailLower]
  );

  // Owner Creator Integrations Settings (NEVER shown to regular users)
  const [stripeCheckoutUrl, setStripeCheckoutUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-stripe-url') || APP_CONFIG.PRO_CHECKOUT_URL
  );
  const [stripeAnnualUrl, setStripeAnnualUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-stripe-annual-url') || APP_CONFIG.PRO_ANNUAL_CHECKOUT_URL
  );
  const [stripePortalUrl, setStripePortalUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-stripe-portal-url') || APP_CONFIG.STRIPE_BILLING_PORTAL_URL
  );
  const [webhookUrl, setWebhookUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-webhook-url') || APP_CONFIG.USER_TRACKING_WEBHOOK_URL
  );
  const [apiBaseUrl, setApiBaseUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-api-base-url') || APP_CONFIG.API_BASE_URL
  );
  const [coachApiUrl, setCoachApiUrl] = useState<string>(
    () => localStorage.getItem('pomodoro-coach-api-url') || APP_CONFIG.COACH_API_URL
  );
  const [web3FormsKey, setWeb3FormsKey] = useState<string>(
    () => localStorage.getItem('pomodoro-web3forms-key') || APP_CONFIG.WEB3FORMS_ACCESS_KEY
  );
  const [adminInboxSecret, setAdminInboxSecret] = useState<string>(
    () => localStorage.getItem('pomodoro-admin-inbox-secret') || ''
  );
  const [isSyncingInbox, setIsSyncingInbox] = useState(false);
  const [lastInboxSyncError, setLastInboxSyncError] = useState<string | null>(null);
  const [formSubmitNeedsActivation, setFormSubmitNeedsActivation] = useState<boolean>(
    () => localStorage.getItem('pomodoro-formsubmit-needs-activation') === 'true'
  );

  const handleStripeCheckout = useCallback(
    async (plan: 'monthly' | 'annual') => {
      setStripeStatusNotice(null);
      const rawPaymentLink = plan === 'annual' ? stripeAnnualUrl : stripeCheckoutUrl;
      const directPaymentLink = buildStripePaymentLinkUrl(rawPaymentLink, {
        email: currentGmailLower || undefined,
        visitorId,
      });

      const checkoutEndpoint = resolvePaymentEndpoint('/api/create-checkout-session');
      if (checkoutEndpoint) {
        setStripeCheckoutLoading(true);
        try {
          const res = await fetch(checkoutEndpoint, {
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
          // Fall through cleanly to Stripe Payment Link if configured
        } finally {
          setStripeCheckoutLoading(false);
        }
      }

      if (directPaymentLink) {
        trackAnonymousEvent('checkout_started', { plan, via: 'stripe_payment_link' });
        window.open(directPaymentLink, '_blank', 'noopener,noreferrer');
        return;
      }

      setStripeStatusNotice(
        isOwner
          ? 'Connect your Vercel backend (with STRIPE_SECRET_KEY) or add Stripe Payment Links in Admin Inbox → Creator Integrations to activate live checkout.'
          : 'Pro checkout is opening soon! In the meantime, enjoy Dragon Ball Super + your 1 Free Bonus World.'
      );
    },
    [stripeAnnualUrl, stripeCheckoutUrl, currentGmailLower, visitorId, isOwner]
  );

  const handleRestoreProByEmail = useCallback(
    async (emailInput: string) => {
      const result = await restoreProSubscriptionByEmail(emailInput);
      if (result.status === 'active') {
        unlockProForCurrentUser(result.email || emailInput);
        setLockedThemeAttempt(null);
        setStripeStatusNotice(null);
        setWelcomeThemeBanner(
          `🎉 Pro Restored! All ${Object.keys(PRESET_THEMES).length}+ 4K Worlds & Dynamic Orbs are unlocked!`
        );
        setTimeout(() => setWelcomeThemeBanner(null), 5500);
        trackAnonymousEvent('pro_unlocked', { via: 'email_restore', plan: result.plan });
      }
      return result;
    },
    [unlockProForCurrentUser]
  );

  const handleOpenBillingPortal = useCallback(async () => {
    if (stripePortalUrl) {
      window.open(stripePortalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    const portalEndpoint = resolvePaymentEndpoint('/api/create-portal-session');
    if (currentGmailLower && portalEndpoint) {
      try {
        const res = await fetch(portalEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: currentGmailLower,
            returnUrl: window.location.origin + window.location.pathname,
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
  }, [stripePortalUrl, currentGmailLower]);

  // Strictly Verify Stripe Return (?pro=success&session_id=cs_... or ?pro=cancelled)
  const handledProReturnRef = useRef(false);
  useEffect(() => {
    if (handledProReturnRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const proStatus = params.get('pro');
    if (!proStatus) return;

    handledProReturnRef.current = true;
    const sessionId = params.get('session_id');

    if (proStatus === 'cancelled') {
      window.history.replaceState({}, '', window.location.pathname);
      setStripeStatusNotice('Checkout was cancelled — no charge was made. Enjoy your free worlds anytime!');
      setShowProModal(true);
      return;
    }

    if (proStatus === 'success') {
      setWelcomeThemeBanner('⏳ Verifying your Stripe Pro checkout...');
      void verifyStripeCheckoutSession(sessionId).then(result => {
        window.history.replaceState({}, '', window.location.pathname);
        if (result.status === 'verified') {
          unlockProForCurrentUser(result.email || currentGmailLower);
          setLockedThemeAttempt(null);
          setStripeStatusNotice(null);
          setWelcomeThemeBanner(
            `🎉 Welcome to Focus Arena PRO! All ${Object.keys(PRESET_THEMES).length}+ 4K Worlds & Dynamic Orbs are now unlocked!`
          );
          setTimeout(() => setWelcomeThemeBanner(null), 6000);
          trackAnonymousEvent('pro_unlocked', {
            via: 'stripe_verified',
            plan: result.plan,
          });
        } else {
          setWelcomeThemeBanner(null);
          setStripeStatusNotice(
            result.message ||
              'We could not confirm payment yet. If you just subscribed, tap "Restore Pro" below with your receipt email.'
          );
          setShowProModal(true);
        }
      });
    }
  }, [currentGmailLower, unlockProForCurrentUser]);

  // Anonymous Active User Ping on App Load
  useEffect(() => {
    trackAnonymousEvent('session_start', {
      is_guest: !userProfile?.gmail,
      has_profile: Boolean(userProfile),
    });
  }, []);

  // Task Privacy Screen Toggle
  const [isTasksPrivate, setIsTasksPrivate] = useState<boolean>(
    () => localStorage.getItem('pomodoro-tasks-private') === 'true'
  );
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);

  const toggleTasksPrivacy = useCallback(() => {
    setIsTasksPrivate(prev => {
      const next = !prev;
      localStorage.setItem('pomodoro-tasks-private', String(next));
      if (next) setHoveredTaskId(null);
      return next;
    });
  }, []);

  // Username-Only Cross-Device Cloud Sync & Real-Time Online Presence States
  const [syncPinInput, setSyncPinInput] = useState<string>(userProfile?.syncPin || '');
  const [accountSyncKey, setAccountSyncKey] = useState<string>(
    () => userProfile?.accountKey || localStorage.getItem('pomodoro-sync-account-key') || ''
  );
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>(
    () => (isCloudSyncConfigured() ? 'synced' : 'local')
  );
  const [liveOnlineUsers, setLiveOnlineUsers] = useState<LiveOnlineUser[]>([]);
  const [supabaseUrlInput, setSupabaseUrlInput] = useState<string>(
    () => localStorage.getItem('pomodoro-supabase-url') || APP_CONFIG.SUPABASE_URL
  );
  const [supabaseAnonInput, setSupabaseAnonInput] = useState<string>(
    () => localStorage.getItem('pomodoro-supabase-anon-key') || APP_CONFIG.SUPABASE_ANON_KEY
  );

  // Spotify OAuth PKCE External App Sync + Built-In Music Hub
  const [spotifyClientId, setSpotifyClientId] = useState<string>(
    () => localStorage.getItem('pomodoro-spotify-client-id') || APP_CONFIG.SPOTIFY_CLIENT_ID
  );
  const [spotifyConnected, setSpotifyConnected] = useState<boolean>(() => isSpotifyAccountConnected());
  const [spotifyLiveTrack, setSpotifyLiveTrack] = useState<SpotifyLivePlayback | null>(null);
  const [externalMusicActive, setExternalMusicActive] = useState<boolean>(
    () => localStorage.getItem('pomodoro-external-music-on') === 'true'
  );
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [activeMusicEmbed, setActiveMusicEmbed] = useState<string>(
    () => localStorage.getItem('pomodoro-music-embed') || MUSIC_PRESETS[0].embedUrl
  );
  const [musicError, setMusicError] = useState('');
  const spotifyEmbedContainerRef = useRef<HTMLDivElement | null>(null);
  const spotifyControllerRef = useRef<any>(null);

  const isAppleMusicEmbed = activeMusicEmbed.includes('embed.music.apple.com');

  const toggleExternalMusicActive = useCallback(() => {
    setExternalMusicActive(prev => {
      const next = !prev;
      localStorage.setItem('pomodoro-external-music-on', String(next));
      return next;
    });
  }, []);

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

  const handleConnectSpotify = useCallback(async () => {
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
  }, [spotifyClientId]);

  const handleDisconnectSpotify = useCallback(() => {
    disconnectSpotifyAccount();
    setSpotifyConnected(false);
    setSpotifyLiveTrack(null);
    setIsMusicPlaying(false);
  }, []);

  const handleExternalSpotifyControl = useCallback(
    async (action: 'play' | 'pause' | 'next' | 'previous') => {
      if (!spotifyConnected || !spotifyClientId) return;
      const ok = await controlExternalSpotify(spotifyClientId, action);
      if (!ok) {
        setMusicError(
          'Start playing a song on your Spotify app first (playback controls need Spotify Premium).'
        );
        return;
      }
      setMusicError('');
      setTimeout(async () => {
        const track = await fetchExternalSpotifyPlayback(spotifyClientId);
        setSpotifyLiveTrack(track);
        if (track) setIsMusicPlaying(track.isPlaying);
      }, 450);
    },
    [spotifyConnected, spotifyClientId]
  );

  // Official Spotify Embed IFrame API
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

  const handleSelectMusicPreset = useCallback((preset: MusicPreset) => {
    setActiveMusicEmbed(preset.embedUrl);
    localStorage.setItem('pomodoro-music-embed', preset.embedUrl);
    setMusicError('');
  }, []);

  const handleApplyCustomMusicEmbed = useCallback((embedUrl: string) => {
    setActiveMusicEmbed(embedUrl);
    localStorage.setItem('pomodoro-music-embed', embedUrl);
  }, []);

  const handleToggleMusicButton = useCallback(() => {
    if (spotifyConnected && spotifyLiveTrack) {
      void handleExternalSpotifyControl(spotifyLiveTrack.isPlaying ? 'pause' : 'play');
      return;
    }
    setShowMusicDock(prev => !prev);
  }, [spotifyConnected, spotifyLiveTrack, handleExternalSpotifyControl]);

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

  useEffect(() => {
    localStorage.setItem('pomodoro-session-reminder', sessionReminderText);
  }, [sessionReminderText]);

  // Theme State
  const [activeTheme, setActiveTheme] = useState<AppTheme>(() => {
    const savedPrompt =
      userProfile?.interestPrompt || localStorage.getItem('pomodoro-theme-prompt') || 'Dragon Ball';
    const resolved = resolveThemeFromPrompt(savedPrompt);
    if (!isThemeUnlockedForUser(resolved.id)) {
      return PRESET_THEMES.dragonball;
    }
    return resolved;
  });

  const [assistantName, setAssistantName] = useState(
    () => localStorage.getItem('assistantName') || userProfile?.nickname || 'XAKHUNDX'
  );
  const [aiPersonality, setAiPersonality] = useState(
    () => localStorage.getItem('aiPersonality') || 'Mentor'
  );

  // Enforce unlocked world ONLY when Pro/Owner/Bonus entitlement changes (never break Live Preview!)
  const activeThemeIdRef = useRef(activeTheme.id);
  activeThemeIdRef.current = activeTheme.id;
  const isThemeUnlockedRef = useRef(isThemeUnlockedForUser);
  isThemeUnlockedRef.current = isThemeUnlockedForUser;
  const entitlementInitRef = useRef(false);
  useEffect(() => {
    if (!entitlementInitRef.current) {
      entitlementInitRef.current = true;
      return;
    }
    if (!isThemeUnlockedRef.current(activeThemeIdRef.current)) {
      setActiveTheme(PRESET_THEMES.dragonball);
      setAiPersonality(PRESET_THEMES.dragonball.personas[0].id);
    }
  }, [isProMember, isOwner, claimedBonusThemeId]);

  const currentPersona = useMemo(
    () => activeTheme.personas.find(p => p.id === aiPersonality) || activeTheme.personas[0],
    [activeTheme.personas, aiPersonality]
  );

  // Dynamically combine active World + active AI Coach Persona orb artwork & color aura!
  const effectiveTheme = useMemo(
    () => resolveEffectiveTheme(activeTheme, currentPersona),
    [activeTheme, currentPersona]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--primary', effectiveTheme.primary);
    root.style.setProperty('--primary-glow', effectiveTheme.primaryGlow);
    root.style.setProperty('--secondary', effectiveTheme.secondary);
    root.style.setProperty('--accent', effectiveTheme.accent);
    root.style.setProperty('--bg-overlay', effectiveTheme.bgOverlay);
    root.style.setProperty('--bg-gradient', effectiveTheme.bgCssGradient);
    localStorage.setItem('pomodoro-theme-prompt', activeTheme.interestPrompt);
  }, [effectiveTheme, activeTheme.interestPrompt]);

  // Smooth cross-fade state for per-character 4K backgrounds
  const [displayedBgUrl, setDisplayedBgUrl] = useState<string | undefined>(
    effectiveTheme.bgImageUrl
  );
  const [fadingOutBgUrl, setFadingOutBgUrl] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (effectiveTheme.bgImageUrl === displayedBgUrl) return;
    setFadingOutBgUrl(displayedBgUrl);
    setDisplayedBgUrl(effectiveTheme.bgImageUrl);
    const t = setTimeout(() => setFadingOutBgUrl(undefined), 700);
    return () => clearTimeout(t);
  }, [effectiveTheme.bgImageUrl, displayedBgUrl]);

  // Preload active world's per-persona orbs & backgrounds for 0ms flicker-free character switches
  useEffect(() => {
    if (typeof Image === 'undefined') return;
    const urls = new Set<string>();
    if (activeTheme.bgImageUrl) urls.add(activeTheme.bgImageUrl);
    if (activeTheme.orbImageUrl) urls.add(activeTheme.orbImageUrl);
    for (const p of activeTheme.personas) {
      if (p.visuals?.bgImageUrl) urls.add(p.visuals.bgImageUrl);
      if (p.visuals?.orbImageUrl) urls.add(p.visuals.orbImageUrl);
    }
    const imgs: HTMLImageElement[] = [];
    for (const url of urls) {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      imgs.push(img);
    }
    return () => {
      imgs.length = 0;
    };
  }, [activeTheme]);

  // Tasks + Active Pinned Task + 5-Second Non-Destructive Undo Stack
  const [tasks, setTasks] = useState<Task[]>(() => {
    const saved = localStorage.getItem('pomodoro-tasks');
    if (!saved) return [];
    try {
      return normalizeTasks(JSON.parse(saved));
    } catch {
      return [];
    }
  });

  const [activeTaskId, setActiveTaskId] = useState<string | null>(() => {
    const saved = localStorage.getItem('pomodoro-active-task-id');
    return saved || null;
  });

  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;
  const activeTaskIdRef = useRef(activeTaskId);
  activeTaskIdRef.current = activeTaskId;

  const [undoStack, setUndoStack] = useState<UndoTaskPayload[]>([]);
  const undoStackRef = useRef(undoStack);
  undoStackRef.current = undoStack;
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const undoPayload = undoStack.length > 0 ? undoStack[undoStack.length - 1] : null;

  useEffect(() => {
    localStorage.setItem('pomodoro-tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    if (activeTaskId) {
      localStorage.setItem('pomodoro-active-task-id', activeTaskId);
    } else {
      localStorage.removeItem('pomodoro-active-task-id');
    }
  }, [activeTaskId]);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const resetUndoTimeout = useCallback(() => {
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => {
      setUndoStack([]);
      undoTimerRef.current = null;
    }, UNDO_TIMEOUT_MS);
  }, []);

  const pushUndoEntry = useCallback(
    (entry: Omit<UndoTaskPayload, 'id' | 'expiresAt'>) => {
      const fullEntry: UndoTaskPayload = {
        ...entry,
        id: createId('undo'),
        expiresAt: Date.now() + UNDO_TIMEOUT_MS,
      };
      setUndoStack(prev => [...prev.slice(-9), fullEntry]);
      resetUndoTimeout();
    },
    [resetUndoTimeout]
  );

  const handleUndoDelete = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const latest = stack[stack.length - 1];
    const remaining = stack.slice(0, -1);

    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }

    const restored = restoreUndoTasks(tasksRef.current, activeTaskIdRef.current, latest);
    tasksRef.current = restored.tasks;
    activeTaskIdRef.current = restored.activeTaskId;
    setTasks(restored.tasks);
    setActiveTaskId(restored.activeTaskId);

    if (remaining.length > 0) {
      const refreshed = remaining.map((item, idx) =>
        idx === remaining.length - 1
          ? { ...item, id: createId('undo'), expiresAt: Date.now() + UNDO_TIMEOUT_MS }
          : item
      );
      setUndoStack(refreshed);
      resetUndoTimeout();
    } else {
      setUndoStack([]);
    }
  }, [resetUndoTimeout]);

  const handleDismissUndo = useCallback(() => {
    if (undoTimerRef.current) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setUndoStack([]);
  }, []);

  const activeTask = useMemo(
    () => (activeTaskId ? tasks.find(t => t.id === activeTaskId && !t.completed) || null : null),
    [tasks, activeTaskId]
  );

  const topIncompleteTask = useMemo(
    () => tasks.find(t => !t.completed) || null,
    [tasks]
  );

  // Gamification & Power Level
  const [powerLevel, setPowerLevel] = useState<number>(() => {
    const v2Saved = localStorage.getItem('pomodoro-power-v2');
    if (v2Saved !== null) {
      return parseInt(v2Saved, 10) || 0;
    }
    return APP_CONFIG.INITIAL_POWER_LEVEL;
  });

  const [unlockedAchievementIds, setUnlockedAchievementIds] = useState<string[]>(() => {
    const saved = localStorage.getItem('pomodoro-unlocked-achievements');
    if (!saved) return [];
    try {
      return JSON.parse(saved);
    } catch {
      return [];
    }
  });
  const [achievementQueue, setAchievementQueue] = useState<AchievementMilestone[]>([]);
  const [currentToast, setCurrentToast] = useState<AchievementMilestone | null>(null);
  const [burstTrigger, setBurstTrigger] = useState(0);

  // Feedback & Survey State
  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackEmail, setFeedbackEmail] = useState(() => userProfile?.gmail || '');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<FeedbackBannerStatus | null>(null);

  const [surveyRating, setSurveyRating] = useState(5);
  const [surveyFavTheme, setSurveyFavTheme] = useState(PRESET_THEMES.dragonball.name);
  const [surveyThemeRequest, setSurveyThemeRequest] = useState('');
  const [surveyComments, setSurveyComments] = useState('');
  const [surveySubmitting, setSurveySubmitting] = useState(false);
  const [surveyStatus, setSurveyStatus] = useState<FeedbackBannerStatus | null>(null);

  useEffect(() => {
    localStorage.setItem('assistantName', assistantName);
    localStorage.setItem('aiPersonality', aiPersonality);
    localStorage.setItem('pomodoro-power-v2', powerLevel.toString());
  }, [assistantName, aiPersonality, powerLevel]);

  useEffect(() => {
    localStorage.setItem('pomodoro-unlocked-achievements', JSON.stringify(unlockedAchievementIds));
  }, [unlockedAchievementIds]);

  // Timer Configuration State (Note: ticking `timeLeft` lives strictly inside PomodoroTimer!)
  const [workDuration, setWorkDuration] = useState(() =>
    parseInt(localStorage.getItem('pomodoro-work-time') || '25', 10)
  );
  const [workSecondsExtra, setWorkSecondsExtra] = useState(() =>
    parseInt(localStorage.getItem('pomodoro-work-secs') || '0', 10)
  );
  const [breakDuration, setBreakDuration] = useState(() =>
    parseInt(localStorage.getItem('pomodoro-break-time') || '5', 10)
  );
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setMode] = useState<'Work' | 'Break'>('Work');
  const timerRef = useRef<PomodoroTimerHandle | null>(null);

  useEffect(() => {
    localStorage.setItem('pomodoro-work-time', workDuration.toString());
    localStorage.setItem('pomodoro-work-secs', workSecondsExtra.toString());
    localStorage.setItem('pomodoro-break-time', breakDuration.toString());
  }, [workDuration, workSecondsExtra, breakDuration]);

  // Panel Collapse & Expandable Wide Task Bar State
  const [isLeftOpen, setIsLeftOpen] = useState(true);
  const [isRightOpen, setIsRightOpen] = useState(true);
  const [isTasksExpanded, setIsTasksExpanded] = useState(false);

  const toggleTasksExpanded = useCallback(() => {
    setIsTasksExpanded(prev => {
      const next = !prev;
      setHoveredTaskId(null);
      if (next) setIsRightOpen(true);
      return next;
    });
  }, []);

  // Multi-Turn AI Coach Conversation State
  const createInitialGreetingTurn = useCallback(
    (personaObj = currentPersona): ChatTurn => ({
      id: createId('greet'),
      sender: 'ai',
      author: personaObj.characterName,
      text: buildDynamicPersonaGreeting(
        personaObj,
        userProfile?.nickname || assistantName,
        tasks.filter(t => !t.completed).length,
        focusMetrics.streak
      ),
      timestamp: formatChatTime(),
    }),
    [currentPersona, userProfile?.nickname, assistantName, tasks, focusMetrics.streak]
  );

  const [chatHistory, setChatHistory] = useState<ChatTurn[]>(() => [createInitialGreetingTurn()]);
  const [isTyping, setIsTyping] = useState(false);
  const chatHistoryRef = useRef(chatHistory);
  chatHistoryRef.current = chatHistory;

  const appendAiChatMessage = useCallback(
    (text: string, authorName?: string) => {
      setChatHistory(prev => [
        ...prev.slice(-24),
        {
          id: createId('ai'),
          sender: 'ai',
          author: authorName || currentPersona.characterName,
          text,
          timestamp: formatChatTime(),
        },
      ]);
    },
    [currentPersona.characterName]
  );

  const prevPersonaKeyRef = useRef<string>(`${activeTheme.id}:${aiPersonality}`);
  useEffect(() => {
    const nextKey = `${activeTheme.id}:${aiPersonality}`;
    if (prevPersonaKeyRef.current !== nextKey) {
      prevPersonaKeyRef.current = nextKey;
      setChatHistory([createInitialGreetingTurn(currentPersona)]);
    }
  }, [activeTheme.id, aiPersonality, currentPersona, createInitialGreetingTurn]);

  // Check for newly unlocked Achievement Milestones ONLY when powerLevel rises
  // (prevents noisy toast/audio blasts when simply browsing worlds at high power!)
  const prevPowerLevelRef = useRef<number>(powerLevel);
  useEffect(() => {
    const prevPower = prevPowerLevelRef.current;
    prevPowerLevelRef.current = powerLevel;
    if (powerLevel <= 0 || powerLevel <= prevPower) return;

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
        appendAiChatMessage(currentPersona.over9000Quote(userProfile?.nickname || assistantName));
      } else {
        playSound('achievement');
      }
    }
  }, [powerLevel, activeTheme]);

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

  // AI Interaction Handler (Multi-Turn Chat Memory + Serverless /api/coach with seamless fallback)
  const activeAiRequestsRef = useRef(0);
  const handleAIInteraction = useCallback(
    async (
      prompt: string,
      overridePower?: number,
      overrideTasks?: Task[],
      showUserBubble = false,
      overrideActiveTaskId?: string | null
    ) => {
      const clean = prompt.trim();
      if (!clean) return;

      const baseHistory = chatHistoryRef.current;
      const nextHistory = showUserBubble
        ? [
            ...baseHistory.slice(-23),
            {
              id: createId('usr'),
              sender: 'user' as const,
              author: userProfile?.nickname || assistantName,
              text: clean,
              timestamp: formatChatTime(),
            },
          ]
        : baseHistory;

      if (showUserBubble) {
        setChatHistory(nextHistory);
      }

      activeAiRequestsRef.current += 1;
      setIsTyping(true);
      try {
        const currentSecs = timerRef.current?.getTimeLeft() ?? workDuration * 60 + workSecondsExtra;
        const response = await askGemini(
          clean,
          overrideTasks || tasks,
          { mode, timeLeft: currentSecs },
          currentPersona,
          userProfile?.nickname || assistantName,
          overridePower ?? powerLevel,
          nextHistory,
          overrideActiveTaskId !== undefined ? overrideActiveTaskId : activeTaskId
        );
        appendAiChatMessage(response);
      } finally {
        activeAiRequestsRef.current = Math.max(0, activeAiRequestsRef.current - 1);
        if (activeAiRequestsRef.current === 0) {
          setIsTyping(false);
        }
      }
    },
    [
      userProfile?.nickname,
      assistantName,
      tasks,
      mode,
      workDuration,
      workSecondsExtra,
      currentPersona,
      powerLevel,
      activeTaskId,
      appendAiChatMessage,
    ]
  );

  const handleSendCoachMessage = useCallback(
    (msg: string) => {
      void handleAIInteraction(msg, undefined, undefined, true);
    },
    [handleAIInteraction]
  );

  // Timer Session Complete Callback (from isolated PomodoroTimer)
  const handleSessionComplete = useCallback(
    (completedMode: 'Work' | 'Break', completedMins: number) => {
      if (sessionReminderText.trim()) {
        setReminderAlertBanner(sessionReminderText.trim());
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        new Notification(
          completedMode === 'Work' ? '⚡ Focus Session Complete!' : '⏱️ Break Over — Back to Focus!',
          {
            body: sessionReminderText.trim() || `Nice work, ${userProfile?.nickname || assistantName}!`,
          }
        );
      }

      if (completedMode === 'Work') {
        logFocusActivity(completedMins, 1, 0);
        trackAnonymousEvent('pomodoro_completed', { minutes: completedMins, theme: activeTheme.id });

        let updatedTasks = tasks;
        if (activeTaskId && tasks.some(t => t.id === activeTaskId && !t.completed)) {
          updatedTasks = incrementTaskPomodoros(tasks, activeTaskId);
          setTasks(updatedTasks);
        }

        const nextPower = powerLevel + APP_CONFIG.POWER_PER_POMODORO;
        setPowerLevel(nextPower);
        void handleAIInteraction(
          'The Work session has elapsed! What should I prioritize next?',
          nextPower,
          updatedTasks,
          false,
          activeTaskId
        );
      } else {
        void handleAIInteraction('Break is over! Ready to jump back into Work mode.');
      }
    },
    [
      sessionReminderText,
      userProfile?.nickname,
      assistantName,
      logFocusActivity,
      activeTheme.id,
      tasks,
      activeTaskId,
      powerLevel,
      handleAIInteraction,
    ]
  );

  // Global Keyboard Shortcuts (Escape, Space, P, E, ?)
  const hasOpenOverlay = Boolean(
    showOnboardingModal ||
      showThemeModal ||
      showFeedbackModal ||
      showGoogleSurveyModal ||
      showAchievementsModal ||
      showUsersModal ||
      showMusicDock ||
      showReminderSyncModal ||
      showProModal ||
      showAccountModal ||
      showStatsModal ||
      showAdminInboxModal ||
      showLegalModal ||
      showShortcutsModal
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = matchGlobalShortcut(e, {
        hasOpenOverlay,
        isEditingTimer: Boolean(timerRef.current?.isEditing()),
        isShortcutsOpen: showShortcutsModal,
      });
      if (!action) return;

      if (action === 'escape') {
        if (showShortcutsModal) setShowShortcutsModal(false);
        else if (showLegalModal) setShowLegalModal(null);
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
        else if (timerRef.current?.isEditing()) timerRef.current.closeEdit();
        else if (isTasksExpanded) setIsTasksExpanded(false);
        return;
      }

      if (action === 'toggle_shortcuts_help') {
        e.preventDefault();
        setShowShortcutsModal(prev => !prev);
        return;
      }

      if (action === 'toggle_timer') {
        e.preventDefault();
        timerRef.current?.toggle();
        return;
      }

      if (action === 'toggle_privacy') {
        e.preventDefault();
        toggleTasksPrivacy();
        return;
      }

      if (action === 'toggle_expand') {
        if (window.innerWidth > 900) {
          e.preventDefault();
          toggleTasksExpanded();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    hasOpenOverlay,
    showShortcutsModal,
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
    toggleTasksPrivacy,
    toggleTasksExpanded,
  ]);

  // Task Operations
  const handleAddTask = useCallback((cleanText: string, priority?: TaskPriority) => {
    const newTask: Task = {
      id: createId('task'),
      text: cleanText,
      completed: false,
      ...(priority ? { priority } : {}),
    };
    setTasks(prev => [...prev, newTask]);
  }, []);

  const handleToggleTask = useCallback(
    (id: string, text: string, completed: boolean) => {
      const nextCompleted = !completed;
      const updatedTasks = tasks.map(t => (t.id === id ? { ...t, completed: nextCompleted } : t));
      setTasks(updatedTasks);

      if (nextCompleted && activeTaskId === id) {
        setActiveTaskId(null);
      }

      if (nextCompleted) {
        playSound('ding');
        logFocusActivity(0, 0, 1);
        const nextPower = powerLevel + APP_CONFIG.POWER_PER_TASK;
        setPowerLevel(nextPower);
        setBurstTrigger(prev => prev + 1);
        if (
          nextPower < APP_CONFIG.OVER_9000_THRESHOLD ||
          powerLevel >= APP_CONFIG.OVER_9000_THRESHOLD
        ) {
          void handleAIInteraction(
            `Task status update: Just completed "${text}".`,
            nextPower,
            updatedTasks,
            false,
            activeTaskId === id ? null : activeTaskId
          );
        }
      } else {
        setPowerLevel(prev => Math.max(0, prev - APP_CONFIG.POWER_PER_TASK));
      }
    },
    [tasks, activeTaskId, logFocusActivity, powerLevel, handleAIInteraction]
  );

  const handleCompleteActiveTask = useCallback(
    (task: Task) => {
      handleToggleTask(task.id, task.text, task.completed);
    },
    [handleToggleTask]
  );

  const handleUpdateTaskText = useCallback((id: string, newText: string) => {
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, text: newText } : t)));
  }, []);

  const handleDeleteTask = useCallback(
    (id: string) => {
      const originalIndex = tasks.findIndex(t => t.id === id);
      if (originalIndex < 0) return;
      const target = tasks[originalIndex];
      const prevActive = activeTaskId;
      const wasPinned = prevActive === id;
      const nextTasks = tasks.filter(t => t.id !== id);
      setTasks(nextTasks);
      if (wasPinned) setActiveTaskId(null);
      if (hoveredTaskId === id) setHoveredTaskId(null);

      const safeLabel = isTasksPrivate
        ? 'Task deleted'
        : `Deleted "${target.text.slice(0, 32)}${target.text.length > 32 ? '…' : ''}"`;
      pushUndoEntry({
        kind: 'delete',
        label: safeLabel,
        deletedTask: target,
        originalIndex,
        wasPinned,
        previousActiveTaskId: prevActive,
      });
    },
    [tasks, activeTaskId, hoveredTaskId, isTasksPrivate, pushUndoEntry]
  );

  const handleClearAllTasks = useCallback(() => {
    if (tasks.length === 0) return;
    const snapshot = tasks;
    const prevActive = activeTaskId;
    setTasks([]);
    setActiveTaskId(null);
    setHoveredTaskId(null);

    pushUndoEntry({
      kind: 'clear_all',
      label: `Cleared ${snapshot.length} ${snapshot.length === 1 ? 'task' : 'tasks'}`,
      clearedTasks: snapshot,
      previousActiveTaskId: prevActive,
    });
    appendAiChatMessage(
      `Task list cleared clean, ${userProfile?.nickname || assistantName}! Ready for a fresh batch of objectives.`
    );
  }, [tasks, activeTaskId, pushUndoEntry, appendAiChatMessage, userProfile?.nickname, assistantName]);

  const handleResetPowerLevel = useCallback(() => {
    setPowerLevel(0);
    setUnlockedAchievementIds([]);
    setAchievementQueue([]);
    setCurrentToast(null);
    appendAiChatMessage(
      `${activeTheme.powerLabel} reset to 0! Complete tasks (+1,000 each) to climb back to 9,000!`
    );
  }, [appendAiChatMessage, activeTheme.powerLabel]);

  const handleReorderTasks = useCallback((fromIndex: number, toIndex: number) => {
    setTasks(prev => reorderTasks(prev, fromIndex, toIndex));
  }, []);

  const handleCycleTaskPriority = useCallback((taskId: string) => {
    setTasks(prev => {
      const target = prev.find(t => t.id === taskId);
      if (!target) return prev;
      return setTaskPriority(prev, taskId, cycleTaskPriority(target.priority));
    });
  }, []);

  const handleSortTasksByPriority = useCallback(() => {
    setTasks(prev => sortTasksByPriority(prev));
  }, []);

  const handleAddSubtask = useCallback((taskId: string, text: string) => {
    setTasks(prev => addSubtaskItem(prev, taskId, text));
  }, []);

  const handleToggleSubtask = useCallback((taskId: string, subtaskId: string) => {
    setTasks(prev => toggleSubtaskItem(prev, taskId, subtaskId));
  }, []);

  const handleUpdateSubtaskText = useCallback((taskId: string, subtaskId: string, text: string) => {
    setTasks(prev => updateSubtaskText(prev, taskId, subtaskId, text));
  }, []);

  const handleDeleteSubtask = useCallback((taskId: string, subtaskId: string) => {
    setTasks(prev => deleteSubtaskItem(prev, taskId, subtaskId));
  }, []);

  // Sign Out
  const handleSignOut = useCallback(() => {
    void removePresenceHeartbeat(visitorId);
    soundscapeEngine.stop();
    setActiveSoundscape('off');
    timerRef.current?.pause();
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
  }, [visitorId]);

  // 4K World Synthesis Pipeline (tracks & clears timers so rapid theme switching never fires stale paywalls!)
  const themeGenTimersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clearThemeGenTimers = useCallback(() => {
    for (const id of themeGenTimersRef.current) {
      clearTimeout(id);
    }
    themeGenTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearThemeGenTimers();
  }, [clearThemeGenTimers]);

  const triggerThemeGenerationWithLoading = useCallback(
    (promptValue: string, overrideGmail?: string, overrideBonusId?: string | null) => {
      clearThemeGenTimers();
      const clean = promptValue.trim() || 'Dragon Ball';
      setThemePromptInput(clean);
      const resolved = resolveThemeFromPrompt(clean);
      const unlocked = isThemeUnlockedForUser(resolved.id, overrideGmail, overrideBonusId);

      setLockedThemeAttempt(null);
      setIsGeneratingTheme(true);
      setThemeGenProgress(18);
      setThemeGenStage(`Analyzing universe lore & characters for "${clean}"...`);

      const t1 = setTimeout(() => {
        setThemeGenProgress(54);
        setThemeGenStage(`Synthesizing 4K Widescreen Environment (${resolved.name})...`);
      }, 380);

      const t2 = setTimeout(() => {
        setThemeGenProgress(86);
        setThemeGenStage(
          `Rendering 3D Orb Personas (${resolved.personas.map(p => p.characterName).join(', ')})...`
        );

        const t3 = setTimeout(() => {
          setThemeGenProgress(100);
          setActiveTheme(resolved);
          setAiPersonality(resolved.personas[0]?.id || 'Mentor');
          setUserProfile(prev => {
            if (!prev) return prev;
            const updated = {
              ...prev,
              interestPrompt: clean,
              lastActive: new Date().toISOString(),
            };
            localStorage.setItem('pomodoro-user-profile', JSON.stringify(updated));
            return updated;
          });
          setIsGeneratingTheme(false);
          trackAnonymousEvent('theme_activated', { theme: resolved.id, unlocked });

          if (!unlocked) {
            setLockedThemeAttempt(resolved);
            setWelcomeThemeBanner(
              `✨ Live Preview: ${resolved.name}! Upgrade to Pro (${APP_CONFIG.PRO_PRICE_DISPLAY}) to unlock all ${Object.keys(PRESET_THEMES).length}+ worlds.`
            );
            const tPaywall = setTimeout(() => setShowProModal(true), 2800);
            themeGenTimersRef.current.push(tPaywall);
          } else {
            setLockedThemeAttempt(null);
            setWelcomeThemeBanner(`✨ Welcome to your 4K World: ${resolved.name}!`);
          }
          playSound('achievement');
          const tBanner = setTimeout(() => setWelcomeThemeBanner(null), 5500);
          themeGenTimersRef.current.push(tBanner);
        }, 420);
        themeGenTimersRef.current.push(t3);
      }, 760);

      themeGenTimersRef.current.push(t1, t2);
    },
    [isThemeUnlockedForUser, clearThemeGenTimers]
  );

  const handleClaimBonusWorld = useCallback(
    (themeId: string) => {
      if (claimedBonusThemeId || themeId === 'dragonball') return;
      const chosen = PRESET_THEMES[themeId];
      if (!chosen) return;
      setClaimedBonusThemeId(themeId);
      localStorage.setItem('pomodoro-bonus-theme-id', themeId);
      setUserProfile(prev => {
        if (!prev) return prev;
        const updated = { ...prev, claimedBonusThemeId: themeId };
        localStorage.setItem('pomodoro-user-profile', JSON.stringify(updated));
        return updated;
      });
      trackAnonymousEvent('bonus_world_claimed', { bonus_theme: themeId }, webhookUrl);
      triggerThemeGenerationWithLoading(chosen.interestPrompt, undefined, themeId);
    },
    [claimedBonusThemeId, webhookUrl, triggerThemeGenerationWithLoading]
  );

  // Cross-Device Sync Helpers
  const applySyncedSnapshot = useCallback(
    (snap: CloudSyncSnapshot, bannerLabel = '☁️ Progress synced across devices!') => {
      if (Array.isArray(snap.tasks)) {
        const cleanTasks = normalizeTasks(snap.tasks);
        setTasks(cleanTasks);
        localStorage.setItem('pomodoro-tasks', JSON.stringify(cleanTasks));
        if (snap.activeTaskId !== undefined) {
          setActiveTaskId(resolveValidActiveTaskId(cleanTasks, snap.activeTaskId || null));
        } else {
          setActiveTaskId(prev => resolveValidActiveTaskId(cleanTasks, prev));
        }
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
        localStorage.setItem(
          'pomodoro-unlocked-achievements',
          JSON.stringify(snap.unlockedAchievementIds)
        );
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
    },
    []
  );

  const buildCurrentSyncSnapshot = useCallback(
    (): CloudSyncSnapshot => ({
      username: userProfile?.nickname || assistantName,
      tasks,
      activeTaskId,
      powerLevel,
      focusHistory,
      unlockedAchievementIds,
      claimedBonusThemeId,
      activeThemeId: activeTheme.id,
      workDuration,
      breakDuration,
      updatedAt: new Date().toISOString(),
    }),
    [
      userProfile?.nickname,
      assistantName,
      tasks,
      activeTaskId,
      powerLevel,
      focusHistory,
      unlockedAchievementIds,
      claimedBonusThemeId,
      activeTheme.id,
      workDuration,
      breakDuration,
    ]
  );

  // Auto-import Magic Sync Link (?sync=FA1-...) on startup
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const syncParam = params.get('sync');
    if (syncParam) {
      const decoded = decodePortableSyncCode(syncParam);
      if (decoded) {
        applySyncedSnapshot(
          decoded,
          `☁️ Synced ${decoded.tasks.length} tasks & streak from your other device!`
        );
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

  // Real-Time Active Users Heartbeat (Username-Only)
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
  }, [
    visitorId,
    userProfile?.nickname,
    assistantName,
    activeTheme.id,
    activeTheme.badge,
    activeTheme.name,
    isRunning,
    mode,
    supabaseUrlInput,
    supabaseAnonInput,
  ]);

  // Auto Cross-Device Cloud Push (debounced 1.2s)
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
    activeTaskId,
    powerLevel,
    focusHistory,
    unlockedAchievementIds,
    claimedBonusThemeId,
    activeTheme.id,
    workDuration,
    breakDuration,
    supabaseUrlInput,
    supabaseAnonInput,
    buildCurrentSyncSnapshot,
  ]);

  useEffect(() => {
    if (!accountSyncKey || !isCloudSyncConfigured()) return;
    let cancelled = false;
    pullCloudProfileSnapshot(accountSyncKey).then(cloud => {
      if (cancelled || !cloud) return;
      if (
        cloud.tasks.length > 0 ||
        cloud.powerLevel > powerLevel ||
        cloud.focusHistory.length > focusHistory.length
      ) {
        applySyncedSnapshot(cloud, `☁️ Synced your progress (${cloud.username}) from the cloud!`);
      }
      setCloudSyncStatus('synced');
    });
    return () => {
      cancelled = true;
    };
  }, [accountSyncKey, supabaseUrlInput, supabaseAnonInput]);

  // Onboarding Submission
  const completeOnboarding = async (asGuest: boolean) => {
    const cleanNickname = nicknameInput.trim() || (asGuest ? 'FocusWarrior' : '');
    const cleanPin = asGuest ? '' : syncPinInput.trim();
    const cleanGmail = asGuest ? '' : gmailInput.trim().toLowerCase();

    if (!cleanNickname) {
      setOnboardingError('Please choose a Username / Nickname (or click Quick Start).');
      return;
    }
    if (cleanPin && cleanPin.length < 4) {
      setOnboardingError(
        'Your optional Sync PIN must be at least 4 digits/characters (or leave blank).'
      );
      return;
    }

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

    if (derivedKey && isCloudSyncConfigured()) {
      const existingCloud = await pullCloudProfileSnapshot(derivedKey);
      if (existingCloud) {
        applySyncedSnapshot(
          existingCloud,
          `☁️ Welcome back, ${cleanNickname}! Your tasks, streak & achievements are synced.`
        );
        return;
      }
    }

    triggerThemeGenerationWithLoading(launchPrompt, cleanGmail, effectiveBonusId);
  };

  const handleOnboardingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void completeOnboarding(false);
  };

  const handleSaveAccountProfile = async (e: React.FormEvent) => {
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
  };

  const cloudInboxStatus = useMemo<'connected_api' | 'connected_supabase' | 'local_only'>(() => {
    void apiBaseUrl;
    void coachApiUrl;
    void supabaseUrlInput;
    void supabaseAnonInput;
    if (resolveBackendOrigin() !== null) return 'connected_api';
    if (isCloudSyncConfigured()) return 'connected_supabase';
    return 'local_only';
  }, [apiBaseUrl, coachApiUrl, supabaseUrlInput, supabaseAnonInput]);

  const refreshAdminInbox = useCallback(async () => {
    if (!isOwner) return;
    setIsSyncingInbox(true);
    try {
      const syncRes = await syncOwnerInboxFromRemote(undefined, adminInboxSecret);
      setLastInboxSyncError(syncRes.error || null);
      if (syncRes.source !== 'none' && syncRes.items.length > 0) {
        setAdminNotifications(prev => {
          const merged = mergeAdminNotifications(prev, syncRes.items);
          localStorage.setItem('pomodoro-admin-notifications', JSON.stringify(merged));
          return merged;
        });
      }
    } finally {
      setIsSyncingInbox(false);
    }
  }, [isOwner, adminInboxSecret]);

  useEffect(() => {
    if (!isOwner) return;
    void refreshAdminInbox();
    const interval = setInterval(() => {
      void refreshAdminInbox();
    }, 60_000);
    return () => clearInterval(interval);
  }, [isOwner, refreshAdminInbox, supabaseUrlInput, supabaseAnonInput, apiBaseUrl]);

  const handleSendTestFeedback = useCallback(async (): Promise<FeedbackDeliveryResult> => {
    const id = createId('fb');
    const createdAtIso = new Date().toISOString();
    const senderName = userProfile?.nickname || APP_CONFIG.OWNER_NAME;
    const sourceHost = typeof window !== 'undefined' ? window.location.host : '';
    const result = await deliverFeedbackSubmission({
      id,
      type: 'feedback',
      nickname: `${senderName} (Diagnostic Test)`,
      contactEmail: userProfile?.gmail || '',
      isGuest: false,
      rating: 5,
      message: 'Owner Admin Panel delivery diagnostic ping.',
      activeTheme: activeTheme.name,
      createdAtIso,
      sourceHost,
      webhookUrl,
    });
    setFormSubmitNeedsActivation(result.needsEmailActivation);
    addAdminNotification({
      id,
      type: 'feedback',
      nickname: `${senderName} (Diagnostic Test)`,
      gmail: extractValidEmail(userProfile?.gmail) || APP_CONFIG.OWNER_EMAIL,
      isGuest: false,
      rating: 5,
      activeTheme: activeTheme.name,
      sourceHost,
      message: 'Owner Admin Panel delivery diagnostic ping.',
      createdAtIso,
      syncedFromCloud: result.channels.cloudInbox,
      deliveryStatus: result.delivered
        ? 'delivered'
        : result.needsEmailActivation
        ? 'needs_activation'
        : 'local_only',
    });
    if (result.channels.cloudInbox || result.channels.apiRelay) {
      void refreshAdminInbox();
    }
    return result;
  }, [userProfile?.nickname, userProfile?.gmail, activeTheme.name, webhookUrl, addAdminNotification, refreshAdminInbox]);

  // Feedback & Survey Submissions (Multi-Channel: Cloud Inbox + Backend API + Email Relay + Webhook)
  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMessage = feedbackMessage.trim();
    if (!trimmedMessage || feedbackSubmitting) return;

    setFeedbackSubmitting(true);
    setFeedbackStatus(null);

    const id = createId('fb');
    const createdAtIso = new Date().toISOString();
    const senderName = userProfile?.nickname || assistantName || 'Guest';
    const validEmail =
      extractValidEmail(feedbackEmail) || extractValidEmail(userProfile?.gmail) || undefined;
    const isGuestSender = !userProfile?.gmail && !validEmail;
    const contactDisplay = validEmail || 'Guest (No Email)';
    const sourceHost = typeof window !== 'undefined' ? window.location.host : '';

    try {
      const result = await deliverFeedbackSubmission({
        id,
        type: 'feedback',
        nickname: senderName,
        contactEmail: validEmail,
        isGuest: isGuestSender,
        rating: feedbackRating,
        message: trimmedMessage,
        activeTheme: activeTheme.name,
        createdAtIso,
        sourceHost,
        webhookUrl,
      });

      if (result.needsEmailActivation) {
        setFormSubmitNeedsActivation(true);
      } else if (result.channels.emailRelay) {
        setFormSubmitNeedsActivation(false);
      }

      addAdminNotification({
        id,
        type: 'feedback',
        nickname: senderName,
        gmail: contactDisplay,
        isGuest: isGuestSender,
        rating: feedbackRating,
        activeTheme: activeTheme.name,
        sourceHost,
        message: trimmedMessage,
        createdAtIso,
        syncedFromCloud: result.channels.cloudInbox,
        deliveryStatus: result.delivered
          ? 'delivered'
          : result.needsEmailActivation
          ? 'needs_activation'
          : 'local_only',
      });

      if (result.delivered) {
        setFeedbackMessage('');
        setFeedbackStatus({
          kind: 'success',
          text: `✓ Sent! Thank you — your feedback was delivered to ${APP_CONFIG.OWNER_NAME}.`,
        });
      } else {
        setFeedbackStatus({
          kind: 'fallback',
          text: `We couldn't reach the feedback server from this browser right now. Send your message directly with one click below:`,
          mailtoHref: buildOwnerMailtoHref({
            type: 'feedback',
            nickname: senderName,
            contactEmail: validEmail,
            isGuest: isGuestSender,
            rating: feedbackRating,
            message: trimmedMessage,
            activeTheme: activeTheme.name,
          }),
        });
      }
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const handleGoogleSurveySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedComments = surveyComments.trim();
    const trimmedRequest = surveyThemeRequest.trim();
    if ((!trimmedComments && !trimmedRequest) || surveySubmitting) return;

    setSurveySubmitting(true);
    setSurveyStatus(null);

    const id = createId('srv');
    const createdAtIso = new Date().toISOString();
    const senderName = userProfile?.nickname || assistantName || 'Guest';
    const validEmail =
      extractValidEmail(feedbackEmail) || extractValidEmail(userProfile?.gmail) || undefined;
    const isGuestSender = !userProfile?.gmail && !validEmail;
    const contactDisplay = validEmail || 'Guest (No Email)';
    const sourceHost = typeof window !== 'undefined' ? window.location.host : '';
    const combinedMessage = trimmedComments || `Requested Theme/Feature: ${trimmedRequest}`;

    try {
      const result = await deliverFeedbackSubmission({
        id,
        type: 'survey',
        nickname: senderName,
        contactEmail: validEmail,
        isGuest: isGuestSender,
        rating: surveyRating,
        favoriteTheme: surveyFavTheme,
        featureRequest: trimmedRequest || undefined,
        message: combinedMessage,
        activeTheme: activeTheme.name,
        createdAtIso,
        sourceHost,
        webhookUrl,
      });

      if (result.needsEmailActivation) {
        setFormSubmitNeedsActivation(true);
      } else if (result.channels.emailRelay) {
        setFormSubmitNeedsActivation(false);
      }

      addAdminNotification({
        id,
        type: 'survey',
        nickname: senderName,
        gmail: contactDisplay,
        isGuest: isGuestSender,
        rating: surveyRating,
        favoriteTheme: surveyFavTheme,
        featureRequest: trimmedRequest || undefined,
        activeTheme: activeTheme.name,
        sourceHost,
        message: combinedMessage,
        createdAtIso,
        syncedFromCloud: result.channels.cloudInbox,
        deliveryStatus: result.delivered
          ? 'delivered'
          : result.needsEmailActivation
          ? 'needs_activation'
          : 'local_only',
      });

      if (result.delivered) {
        setSurveyThemeRequest('');
        setSurveyComments('');
        setSurveyStatus({
          kind: 'success',
          text: `✓ Form submitted! Delivered directly to ${APP_CONFIG.OWNER_NAME}.`,
        });
        setTimeout(() => {
          setSurveyStatus(null);
          setShowGoogleSurveyModal(false);
        }, 2200);
      } else {
        setSurveyStatus({
          kind: 'fallback',
          text: `We couldn't reach the feedback server from this browser right now. Send your survey directly with one click below:`,
          mailtoHref: buildOwnerMailtoHref({
            type: 'survey',
            nickname: senderName,
            contactEmail: validEmail,
            isGuest: isGuestSender,
            rating: surveyRating,
            favoriteTheme: surveyFavTheme,
            featureRequest: trimmedRequest || undefined,
            message: combinedMessage,
            activeTheme: activeTheme.name,
          }),
        });
      }
    } finally {
      setSurveySubmitting(false);
    }
  };

  // Calendar & OneNote Sync Helpers
  const handleGoogleCalendarSync = useCallback(() => {
    const pendingTasks = tasks
      .filter(t => !t.completed)
      .map(t => `• ${t.text}`)
      .join('\n');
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
  }, [tasks, activeTheme.name, sessionReminderText, workDuration, workSecondsExtra]);

  const handleDownloadIcsCalendar = useCallback(() => {
    const start = new Date();
    const end = new Date(start.getTime() + (workDuration * 60 + workSecondsExtra) * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const pendingTasks = tasks
      .filter(t => !t.completed)
      .map(t => `- ${t.text}`)
      .join('\\n');
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Focus Arena by Ammar Akhund//EN',
      'BEGIN:VEVENT',
      `DTSTART:${fmt(start)}`,
      `DTEND:${fmt(end)}`,
      `SUMMARY:Focus Arena Session (${activeTheme.name})`,
      `DESCRIPTION:Tasks:\\n${pendingTasks || 'Deep Focus'}\\nReminder: ${
        sessionReminderText || 'None'
      }`,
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
  }, [tasks, activeTheme.name, sessionReminderText, workDuration, workSecondsExtra]);

  const handleOneNoteSync = useCallback(() => {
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

    navigator.clipboard
      ?.writeText(noteBody)
      .then(() => {
        setSyncSuccessMsg(
          '✓ Structured checklist copied! Paste (Ctrl+V) directly into Microsoft OneNote or Notion!'
        );
        setTimeout(() => setSyncSuccessMsg(''), 4500);
      })
      .catch(() => {
        setSyncSuccessMsg('Please allow clipboard access and tap again to copy your checklist.');
        setTimeout(() => setSyncSuccessMsg(''), 4000);
      });
  }, [tasks, activeTheme.name, activeTheme.powerLabel, powerLevel, sessionReminderText]);

  const handleExportUsersCsv = useCallback(() => {
    const rows = [
      ['Nickname', 'Gmail', 'Theme Interest', 'Joined At', 'Last Active'],
      ...userRegistry.map(u => [u.nickname, u.gmail, u.interestPrompt, u.joinedAt, u.lastActive]),
    ];
    const csv = rows
      .map(r => r.map(v => `"${(v || '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'focus-arena-users.csv';
    link.click();
  }, [userRegistry]);

  // Derived Display Counters
  const activeUsersCount = Math.max(1, liveOnlineUsers.length);
  const currentThemeUnlockedCount = useMemo(
    () =>
      activeTheme.milestones.filter(
        m => unlockedAchievementIds.includes(m.id) || powerLevel >= m.threshold
      ).length,
    [activeTheme.milestones, unlockedAchievementIds, powerLevel]
  );
  const isAnyMusicActive =
    Boolean(spotifyLiveTrack?.isPlaying) ||
    activeSoundscape !== 'off' ||
    isMusicPlaying ||
    externalMusicActive;

  const hoveredTask = useMemo(
    () => (hoveredTaskId ? tasks.find(t => t.id === hoveredTaskId) || null : null),
    [hoveredTaskId, tasks]
  );

  const handleOpenAccount = useCallback(() => {
    setNicknameInput(userProfile?.nickname || assistantName);
    setGmailInput(userProfile?.gmail || '');
    setShowAccountModal(true);
  }, [userProfile?.nickname, userProfile?.gmail, assistantName]);

  const markCurrentAdminNotificationsRead = useCallback(() => {
    setAdminNotifications(prev => {
      const unreadCloudIds = prev
        .filter(n => !n.read && n.syncedFromCloud)
        .map(n => n.id);
      if (unreadCloudIds.length > 0) {
        void markOwnerInboxReadRemote(unreadCloudIds, undefined, adminInboxSecret);
      }
      if (!prev.some(n => !n.read)) return prev;
      const marked = prev.map(n => ({ ...n, read: true }));
      localStorage.setItem('pomodoro-admin-notifications', JSON.stringify(marked));
      return marked;
    });
  }, [adminInboxSecret]);

  const handleOpenAdminInbox = useCallback(() => {
    setShowAdminInboxModal(true);
    markCurrentAdminNotificationsRead();
    void refreshAdminInbox();
  }, [markCurrentAdminNotificationsRead, refreshAdminInbox]);

  const handleCloseAdminInbox = useCallback(() => {
    markCurrentAdminNotificationsRead();
    setShowAdminInboxModal(false);
  }, [markCurrentAdminNotificationsRead]);

  const handleOpenReminderSync = useCallback(() => {
    setReminderDraftInput(sessionReminderText);
    setReminderConfirmMsg('');
    setShowReminderSyncModal(true);
  }, [sessionReminderText]);

  const handleToggleLeftPanel = useCallback(() => {
    if (isTasksExpanded) {
      setIsTasksExpanded(false);
      setIsLeftOpen(true);
    } else {
      setIsLeftOpen(prev => !prev);
    }
  }, [isTasksExpanded]);

  // Stable memoized UI handlers so React.memo prevents cross-panel re-renders
  const handleOpenThemeModal = useCallback(() => setShowThemeModal(true), []);
  const handleOpenStatsModal = useCallback(() => setShowStatsModal(true), []);
  const handleOpenAchievementsModal = useCallback(() => setShowAchievementsModal(true), []);
  const handleOpenUsersModal = useCallback(() => setShowUsersModal(true), []);
  const handleOpenFeedbackModal = useCallback(() => {
    setFeedbackStatus(null);
    setSurveyStatus(null);
    setFeedbackEmail(prev => prev || userProfile?.gmail || '');
    setShowFeedbackModal(true);
  }, [userProfile?.gmail]);
  const handleToggleMusicDock = useCallback(() => setShowMusicDock(prev => !prev), []);
  const handleCloseMusicDock = useCallback(() => setShowMusicDock(false), []);
  const handleOpenProModal = useCallback(() => setShowProModal(true), []);
  const handleOpenShortcutsModal = useCallback(() => setShowShortcutsModal(true), []);
  const handleRequestCompactExit = useCallback(() => setIsTasksExpanded(false), []);
  const handleResetChat = useCallback(() => {
    setChatHistory([createInitialGreetingTurn(currentPersona)]);
  }, [createInitialGreetingTurn, currentPersona]);

  return (
    <div
      className={`app-container dbz-bg ${isRunning && mode === 'Work' ? 'focus-mode' : ''}`}
      style={{
        background: effectiveTheme.bgCssGradient,
      }}
    >
      {displayedBgUrl && (
        <div
          className="bg-live-layer"
          aria-hidden="true"
          style={{
            backgroundImage: `url(${displayedBgUrl})`,
            animationPlayState: a11yReduceMotion ? 'paused' : 'running',
          }}
        />
      )}
      {fadingOutBgUrl && !a11yReduceMotion && (
        <div
          key={fadingOutBgUrl}
          className="bg-crossfade-out"
          aria-hidden="true"
          style={{ backgroundImage: `url(${fadingOutBgUrl})` }}
        />
      )}
      {/* 3D Interactive Core Canvas */}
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
                  background: `radial-gradient(circle, ${effectiveTheme.accent}, ${effectiveTheme.primary} 60%, transparent)`,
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
            theme={effectiveTheme}
            personaKey={`${activeTheme.id}:${currentPersona.id}`}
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
              {themeGenProgress}% Complete — Building 4K Environment &amp; 3D Orb Shaders
            </span>
          </div>
        </div>
      )}

      {/* Welcome / Status Update Banner */}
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

      {/* Achievement Unlocked Banner */}
      {currentToast && (
        <div
          className={`achievement-toast ${currentToast.isMajor ? 'major' : ''}`}
          role="status"
          aria-live="polite"
        >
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
              {currentToast.isMajor
                ? '⚡ LEGENDARY MILESTONE UNLOCKED ⚡'
                : '🏆 Achievement Unlocked'}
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
            type="button"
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

      {/* 5-Second Undo Protection Toast (Delete / Clear Tasks) */}
      <UndoToast
        undoPayload={undoPayload}
        pendingCount={undoStack.length}
        onUndo={handleUndoDelete}
        onDismiss={handleDismissUndo}
      />

      {/* Top Navigation & Community Bar */}
      <TopNavBar
        userProfile={userProfile}
        assistantName={assistantName}
        isOwner={isOwner}
        isProMember={isProMember}
        activeTheme={activeTheme}
        focusMetrics={focusMetrics}
        currentThemeUnlockedCount={currentThemeUnlockedCount}
        activeUsersCount={activeUsersCount}
        isTasksPrivate={isTasksPrivate}
        spotifyConnected={spotifyConnected}
        spotifyLiveTrack={spotifyLiveTrack}
        activeSoundscape={activeSoundscape}
        isMusicPlaying={isMusicPlaying}
        externalMusicActive={externalMusicActive}
        isAnyMusicActive={isAnyMusicActive}
        showMusicDock={showMusicDock}
        sessionReminderText={sessionReminderText}
        unreadAdminCount={unreadAdminCount}
        adminNotificationsCount={adminNotifications.length}
        onOpenAccount={handleOpenAccount}
        onOpenTheme={handleOpenThemeModal}
        onOpenStats={handleOpenStatsModal}
        onOpenAchievements={handleOpenAchievementsModal}
        onOpenUsers={handleOpenUsersModal}
        onOpenFeedback={handleOpenFeedbackModal}
        onToggleTasksPrivacy={toggleTasksPrivacy}
        onToggleMusicButton={handleToggleMusicButton}
        onToggleMusicDock={handleToggleMusicDock}
        onOpenReminderSync={handleOpenReminderSync}
        onOpenPro={handleOpenProModal}
        onOpenAdminInbox={handleOpenAdminInbox}
      />

      {/* Persistent Floating Music & Focus Sounds Dock */}
      <MusicDock
        showMusicDock={showMusicDock}
        onClose={handleCloseMusicDock}
        isAnyMusicActive={isAnyMusicActive}
        spotifyConnected={spotifyConnected}
        spotifyLiveTrack={spotifyLiveTrack}
        spotifyClientId={spotifyClientId}
        activeSoundscape={activeSoundscape}
        soundscapeVolume={soundscapeVolume}
        isMusicPlaying={isMusicPlaying}
        externalMusicActive={externalMusicActive}
        activeMusicEmbed={activeMusicEmbed}
        isAppleMusicEmbed={isAppleMusicEmbed}
        musicError={musicError}
        setMusicError={setMusicError}
        spotifyEmbedContainerRef={spotifyEmbedContainerRef}
        onSelectSoundscape={handleSelectSoundscape}
        onSoundscapeVolumeChange={setSoundscapeVolume}
        onConnectSpotify={handleConnectSpotify}
        onDisconnectSpotify={handleDisconnectSpotify}
        onExternalSpotifyControl={handleExternalSpotifyControl}
        onToggleExternalMusicActive={toggleExternalMusicActive}
        onSelectMusicPreset={handleSelectMusicPreset}
        onApplyCustomMusicEmbed={handleApplyCustomMusicEmbed}
      />

      {/* Creator Branding, Accessibility, Shortcuts & Legal Trust Footer Bar */}
      <footer className="creator-footer-bar">
        <span>
          ⚡ Built by <strong>{APP_CONFIG.OWNER_NAME}</strong>
        </span>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          className="footer-link-btn"
          style={{ color: '#7dd3fc', fontWeight: 700 }}
          onClick={handleOpenAccount}
          title="Adjust Text Size, High Contrast & Reduce Motion"
        >
          ♿ Easy View
        </button>
        <span aria-hidden="true">•</span>
        <button
          type="button"
          className="footer-link-btn"
          style={{ color: '#cbd5e1', fontWeight: 700 }}
          onClick={() => setShowShortcutsModal(true)}
          title="View helpful keyboard shortcuts (?)"
        >
          ⌨️ Shortcuts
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
        {/* Left Panel: AI Coach Persona Chat */}
        <AiCoachPanel
          isOpen={isLeftOpen}
          isTasksExpanded={isTasksExpanded}
          assistantName={assistantName}
          onAssistantNameChange={setAssistantName}
          activeTheme={activeTheme}
          aiPersonality={aiPersonality}
          onPersonalityChange={setAiPersonality}
          currentPersona={currentPersona}
          chatHistory={chatHistory}
          isTyping={isTyping}
          a11yReduceMotion={a11yReduceMotion}
          onResetChat={handleResetChat}
          onSendMessage={handleSendCoachMessage}
          onToggleLeftPanel={handleToggleLeftPanel}
        />

        {/* Right Panel: Isolated Pomodoro Timer + Pinned Active Task + Zero-Shake Task Workspace */}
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
              setIsRightOpen(prev => !prev);
            }}
          >
            {isRightOpen ? '▶' : '◀'}
          </button>

          {/* ZERO-LAYOUT-SHIFT Floating Full-Task Preview (Sibling of .panel-right so overflow never clips it!) */}
          {!isTasksExpanded && !isTasksPrivate && hoveredTask && hoveredTask.text.length > 24 && (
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
              <div
                style={{
                  fontSize: '0.88rem',
                  color: '#f8fafc',
                  lineHeight: 1.45,
                  wordBreak: 'break-word',
                }}
              >
                {hoveredTask.text}
              </div>
            </div>
          )}

          <div className={`panel panel-right ${isTasksExpanded ? 'expanded' : ''}`}>
            <PomodoroTimer
              ref={timerRef}
              compact={isTasksExpanded}
              mode={mode}
              isRunning={isRunning}
              workDuration={workDuration}
              workSecondsExtra={workSecondsExtra}
              breakDuration={breakDuration}
              autoStartNext={autoStartNext}
              activeThemeName={activeTheme.name}
              activeTask={activeTask}
              topIncompleteTask={topIncompleteTask}
              isTasksPrivate={isTasksPrivate}
              onModeChange={setMode}
              onRunningChange={setIsRunning}
              onWorkDurationChange={setWorkDuration}
              onWorkSecondsChange={setWorkSecondsExtra}
              onBreakDurationChange={setBreakDuration}
              onAutoStartChange={handleAutoStartChange}
              onSessionComplete={handleSessionComplete}
              onRequestCompactExit={handleRequestCompactExit}
              onPinTask={setActiveTaskId}
              onCompleteActiveTask={handleCompleteActiveTask}
              onOpenShortcuts={handleOpenShortcutsModal}
            />

            <TaskWorkspace
              tasks={tasks}
              activeTaskId={activeTaskId}
              powerLevel={powerLevel}
              powerLabel={activeTheme.powerLabel}
              isTasksExpanded={isTasksExpanded}
              isTasksPrivate={isTasksPrivate}
              onToggleTasksExpanded={toggleTasksExpanded}
              onToggleTasksPrivacy={toggleTasksPrivacy}
              onResetPowerLevel={handleResetPowerLevel}
              onClearAllTasks={handleClearAllTasks}
              onAddTask={handleAddTask}
              onToggleTask={handleToggleTask}
              onUpdateTaskText={handleUpdateTaskText}
              onDeleteTask={handleDeleteTask}
              onReorderTasks={handleReorderTasks}
              onPinTask={setActiveTaskId}
              onCycleTaskPriority={handleCycleTaskPriority}
              onSortTasksByPriority={handleSortTasksByPriority}
              onAddSubtask={handleAddSubtask}
              onToggleSubtask={handleToggleSubtask}
              onUpdateSubtaskText={handleUpdateSubtaskText}
              onDeleteSubtask={handleDeleteSubtask}
              onHoverTaskId={setHoveredTaskId}
            />
          </div>
        </div>
      </div>

      {/* Native-Style Mobile Bottom Navigation Bar (< 768px) */}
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

      {/* Modals */}
      <OnboardingModal
        open={showOnboardingModal}
        userProfile={userProfile}
        nicknameInput={nicknameInput}
        setNicknameInput={setNicknameInput}
        syncPinInput={syncPinInput}
        setSyncPinInput={setSyncPinInput}
        onboardingBonusChoice={onboardingBonusChoice}
        setOnboardingBonusChoice={setOnboardingBonusChoice}
        setThemePromptInput={setThemePromptInput}
        onboardingError={onboardingError}
        onClose={() => setShowOnboardingModal(false)}
        onSubmit={handleOnboardingSubmit}
        onQuickGuestStart={() => void completeOnboarding(true)}
      />

      <ThemeModal
        open={showThemeModal}
        onClose={() => setShowThemeModal(false)}
        activeTheme={activeTheme}
        themePromptInput={themePromptInput}
        setThemePromptInput={setThemePromptInput}
        isProMember={isProMember}
        isOwner={isOwner}
        claimedBonusThemeId={claimedBonusThemeId}
        isThemeUnlockedForUser={isThemeUnlockedForUser}
        onGenerateTheme={triggerThemeGenerationWithLoading}
        onClaimBonusWorld={handleClaimBonusWorld}
      />

      <AchievementsModal
        open={showAchievementsModal}
        onClose={() => setShowAchievementsModal(false)}
        activeTheme={activeTheme}
        powerLevel={powerLevel}
        unlockedAchievementIds={unlockedAchievementIds}
      />

      <UsersModal
        open={showUsersModal}
        onClose={() => setShowUsersModal(false)}
        liveOnlineUsers={liveOnlineUsers}
        visitorId={visitorId}
      />

      <FeedbackModals
        showFeedbackModal={showFeedbackModal}
        onCloseFeedback={() => setShowFeedbackModal(false)}
        showGoogleSurveyModal={showGoogleSurveyModal}
        onCloseSurvey={() => setShowGoogleSurveyModal(false)}
        onOpenSurveyFromFeedback={() => {
          setShowFeedbackModal(false);
          setSurveyStatus(null);
          setShowGoogleSurveyModal(true);
        }}
        feedbackRating={feedbackRating}
        setFeedbackRating={setFeedbackRating}
        feedbackEmail={feedbackEmail}
        setFeedbackEmail={setFeedbackEmail}
        feedbackMessage={feedbackMessage}
        setFeedbackMessage={setFeedbackMessage}
        feedbackSubmitting={feedbackSubmitting}
        feedbackStatus={feedbackStatus}
        onFeedbackSubmit={handleFeedbackSubmit}
        surveyRating={surveyRating}
        setSurveyRating={setSurveyRating}
        surveyFavTheme={surveyFavTheme}
        setSurveyFavTheme={setSurveyFavTheme}
        surveyThemeRequest={surveyThemeRequest}
        setSurveyThemeRequest={setSurveyThemeRequest}
        surveyComments={surveyComments}
        setSurveyComments={setSurveyComments}
        surveySubmitting={surveySubmitting}
        surveyStatus={surveyStatus}
        onSurveySubmit={handleGoogleSurveySubmit}
      />

      <ReminderSyncModal
        open={showReminderSyncModal}
        onClose={() => setShowReminderSyncModal(false)}
        sessionReminderText={sessionReminderText}
        reminderDraftInput={reminderDraftInput}
        setReminderDraftInput={setReminderDraftInput}
        reminderConfirmMsg={reminderConfirmMsg}
        syncSuccessMsg={syncSuccessMsg}
        onSaveReminder={closeAfter => {
          setSessionReminderText(reminderDraftInput.trim());
          setReminderConfirmMsg(
            closeAfter
              ? '✓ Reminder Set! Closing...'
              : '✓ Reminder Set! It will alert you when the timer finishes.'
          );
          if (closeAfter) {
            setTimeout(() => setShowReminderSyncModal(false), 700);
          }
        }}
        onClearReminder={() => {
          setSessionReminderText('');
          setReminderDraftInput('');
          setReminderConfirmMsg('Reminder cleared.');
        }}
        onGoogleCalendarSync={handleGoogleCalendarSync}
        onDownloadIcsCalendar={handleDownloadIcsCalendar}
        onOneNoteSync={handleOneNoteSync}
      />

      <ProModal
        open={showProModal}
        onClose={() => setShowProModal(false)}
        lockedThemeAttempt={lockedThemeAttempt}
        onDismissLockedAttempt={() => setLockedThemeAttempt(null)}
        isProMember={isProMember}
        isOwner={isOwner}
        proBillingCycle={proBillingCycle}
        setProBillingCycle={setProBillingCycle}
        stripeCheckoutLoading={stripeCheckoutLoading}
        stripeStatusNotice={stripeStatusNotice}
        defaultRestoreEmail={currentGmailLower}
        onStripeCheckout={handleStripeCheckout}
        onRestoreProByEmail={handleRestoreProByEmail}
        onOpenBillingPortal={handleOpenBillingPortal}
        onOpenThemeModal={() => setShowThemeModal(true)}
        onOpenLegalModal={kind => setShowLegalModal(kind)}
      />

      <AdminInboxModal
        open={showAdminInboxModal}
        isOwner={isOwner}
        onClose={handleCloseAdminInbox}
        adminNotifications={adminNotifications}
        cloudInboxStatus={cloudInboxStatus}
        isSyncingInbox={isSyncingInbox}
        lastInboxSyncError={lastInboxSyncError}
        formSubmitNeedsActivation={formSubmitNeedsActivation}
        onRefreshInbox={() => void refreshAdminInbox()}
        onSendTestFeedback={handleSendTestFeedback}
        onExportUsersCsv={handleExportUsersCsv}
        spotifyClientId={spotifyClientId}
        setSpotifyClientId={setSpotifyClientId}
        supabaseUrlInput={supabaseUrlInput}
        setSupabaseUrlInput={setSupabaseUrlInput}
        supabaseAnonInput={supabaseAnonInput}
        setSupabaseAnonInput={setSupabaseAnonInput}
        stripeCheckoutUrl={stripeCheckoutUrl}
        setStripeCheckoutUrl={setStripeCheckoutUrl}
        stripeAnnualUrl={stripeAnnualUrl}
        setStripeAnnualUrl={setStripeAnnualUrl}
        stripePortalUrl={stripePortalUrl}
        setStripePortalUrl={setStripePortalUrl}
        webhookUrl={webhookUrl}
        setWebhookUrl={setWebhookUrl}
        apiBaseUrl={apiBaseUrl}
        setApiBaseUrl={setApiBaseUrl}
        coachApiUrl={coachApiUrl}
        setCoachApiUrl={setCoachApiUrl}
        web3FormsKey={web3FormsKey}
        setWeb3FormsKey={setWeb3FormsKey}
        adminInboxSecret={adminInboxSecret}
        setAdminInboxSecret={setAdminInboxSecret}
      />

      <AccountModal
        open={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        userProfile={userProfile}
        assistantName={assistantName}
        isOwner={isOwner}
        isProMember={isProMember}
        claimedBonusThemeId={claimedBonusThemeId}
        a11yLargeText={a11yLargeText}
        setA11yLargeText={setA11yLargeText}
        a11yHighContrast={a11yHighContrast}
        setA11yHighContrast={setA11yHighContrast}
        a11yReduceMotion={a11yReduceMotion}
        setA11yReduceMotion={setA11yReduceMotion}
        nicknameInput={nicknameInput}
        setNicknameInput={setNicknameInput}
        syncPinInput={syncPinInput}
        setSyncPinInput={setSyncPinInput}
        gmailInput={gmailInput}
        setGmailInput={setGmailInput}
        cloudSyncStatus={cloudSyncStatus}
        onSaveProfile={handleSaveAccountProfile}
        buildCurrentSyncSnapshot={buildCurrentSyncSnapshot}
        onApplySyncedSnapshot={applySyncedSnapshot}
        onOpenPro={() => setShowProModal(true)}
        onOpenBillingPortal={handleOpenBillingPortal}
        onSignOut={handleSignOut}
        onOpenShortcuts={() => setShowShortcutsModal(true)}
      />

      <StatsModal
        open={showStatsModal}
        onClose={() => setShowStatsModal(false)}
        focusMetrics={focusMetrics}
      />

      <LegalModal kind={showLegalModal} onClose={() => setShowLegalModal(null)} />

      <ShortcutsModal open={showShortcutsModal} onClose={() => setShowShortcutsModal(false)} />
    </div>
  );
}

export default App;
