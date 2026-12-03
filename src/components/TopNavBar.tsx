import React from 'react';
import { APP_CONFIG } from '../config/appConfig';
import type { SoundscapeType } from '../services/soundscapes';
import type { SpotifyLivePlayback } from '../services/spotifyAuth';
import { AppTheme, PRESET_THEMES } from '../themes/themeEngine';
import type { FocusMetrics, UserProfile } from '../types/app';
import { SOUNDSCAPE_LABELS } from '../utils/soundEffects';

interface TopNavBarProps {
  userProfile: UserProfile | null;
  assistantName: string;
  isOwner: boolean;
  isProMember: boolean;
  activeTheme: AppTheme;
  focusMetrics: FocusMetrics;
  currentThemeUnlockedCount: number;
  activeUsersCount: number;
  isTasksPrivate: boolean;
  spotifyConnected: boolean;
  spotifyLiveTrack: SpotifyLivePlayback | null;
  activeSoundscape: SoundscapeType;
  isMusicPlaying: boolean;
  externalMusicActive: boolean;
  isAnyMusicActive: boolean;
  showMusicDock: boolean;
  sessionReminderText: string;
  unreadAdminCount: number;
  adminNotificationsCount: number;
  onOpenAccount: () => void;
  onOpenTheme: () => void;
  onOpenStats: () => void;
  onOpenAchievements: () => void;
  onOpenUsers: () => void;
  onOpenFeedback: () => void;
  onToggleTasksPrivacy: () => void;
  onToggleMusicButton: () => void;
  onToggleMusicDock: () => void;
  onOpenReminderSync: () => void;
  onOpenPro: () => void;
  onOpenAdminInbox: () => void;
}

const TopNavBar: React.FC<TopNavBarProps> = ({
  userProfile,
  assistantName,
  isOwner,
  isProMember,
  activeTheme,
  focusMetrics,
  currentThemeUnlockedCount,
  activeUsersCount,
  isTasksPrivate,
  spotifyConnected,
  spotifyLiveTrack,
  activeSoundscape,
  isMusicPlaying,
  externalMusicActive,
  isAnyMusicActive,
  showMusicDock,
  sessionReminderText,
  unreadAdminCount,
  adminNotificationsCount,
  onOpenAccount,
  onOpenTheme,
  onOpenStats,
  onOpenAchievements,
  onOpenUsers,
  onOpenFeedback,
  onToggleTasksPrivacy,
  onToggleMusicButton,
  onToggleMusicDock,
  onOpenReminderSync,
  onOpenPro,
  onOpenAdminInbox,
}) => {
  return (
    <div className="top-nav-bar">
      <button
        type="button"
        className="nav-pill active-dot"
        onClick={onOpenAccount}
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
        type="button"
        className="nav-pill"
        onClick={onOpenTheme}
        title="Customize or Generate AI Theme by Interest"
      >
        🎨 {activeTheme.badge}
      </button>

      <button
        type="button"
        className="nav-pill"
        onClick={onOpenStats}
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
        onClick={onOpenAchievements}
        aria-label={`Achievements: ${currentThemeUnlockedCount} of ${activeTheme.milestones.length} unlocked`}
        title="View Power Milestones & Achievements"
      >
        🏆 {currentThemeUnlockedCount}/{activeTheme.milestones.length}
      </button>

      <button
        type="button"
        className="nav-pill"
        onClick={onOpenUsers}
        aria-label={`${activeUsersCount} ${activeUsersCount === 1 ? 'Warrior' : 'Warriors'} online now`}
        title="See Warriors Focusing Online Right Now"
      >
        🟢 {activeUsersCount} {activeUsersCount === 1 ? 'Warrior' : 'Warriors'}
      </button>

      <button
        type="button"
        className="nav-pill"
        onClick={onOpenFeedback}
        style={{ borderColor: 'var(--primary)' }}
        title="Send Feedback or Suggest a New World"
      >
        💬 Feedback
      </button>

      <button
        type="button"
        className="nav-pill"
        onClick={onToggleTasksPrivacy}
        aria-pressed={isTasksPrivate}
        aria-label={isTasksPrivate ? 'Show hidden tasks' : 'Hide and blur written tasks for privacy'}
        style={{
          borderColor: isTasksPrivate ? '#f59e0b' : 'rgba(255,255,255,0.16)',
          background: isTasksPrivate ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255,255,255,0.06)',
          color: isTasksPrivate ? '#fde047' : 'white',
        }}
        title={
          isTasksPrivate
            ? 'Tasks are hidden/blurred (Press P or click to reveal)'
            : 'Hide & blur your written tasks for privacy (Shortcut: P)'
        }
      >
        {isTasksPrivate ? '🙈 Tasks Hidden' : '👁️ Privacy'}
      </button>

      {/* Simple, Zero-Jargon Music & Focus Sounds Button */}
      {spotifyConnected && spotifyLiveTrack ? (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
          <button
            type="button"
            className="nav-pill"
            onClick={onToggleMusicButton}
            aria-label={spotifyLiveTrack.isPlaying ? 'Pause Spotify playback' : 'Resume Spotify playback'}
            style={{
              borderRadius: '999px 0 0 999px',
              borderColor: spotifyLiveTrack.isPlaying ? '#1db954' : 'rgba(255,255,255,0.16)',
              background: spotifyLiveTrack.isPlaying
                ? 'rgba(29, 185, 84, 0.22)'
                : 'rgba(255,255,255,0.06)',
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
            onClick={onToggleMusicDock}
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
          onClick={onToggleMusicDock}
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
            ? `🌊 ${SOUNDSCAPE_LABELS[activeSoundscape]}`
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
        type="button"
        className="nav-pill"
        onClick={onOpenReminderSync}
        style={{
          borderColor: sessionReminderText ? '#4ade80' : 'rgba(255,255,255,0.16)',
        }}
        title="Set Post-Session Reminder & Sync with OneNote / Calendar"
      >
        ⏰ {sessionReminderText ? 'Reminder Set ✓' : 'Reminder & Sync'}
      </button>

      <button
        type="button"
        className="nav-pill"
        onClick={onOpenPro}
        style={{
          background: 'linear-gradient(135deg, rgba(168, 85, 247, 0.28), rgba(59, 130, 246, 0.25))',
          borderColor: '#facc15',
        }}
        title={`Explore Focus Arena Pro (${APP_CONFIG.PRO_PRICE_DISPLAY}) & All ${Object.keys(PRESET_THEMES).length}+ 4K Worlds`}
      >
        💎 Pro
      </button>

      {/* Owner-Only Notification Inbox Bar */}
      {isOwner && (
        <button
          type="button"
          className="nav-pill"
          onClick={onOpenAdminInbox}
          style={{
            background: unreadAdminCount > 0 ? 'rgba(239, 68, 68, 0.25)' : 'rgba(250, 204, 21, 0.15)',
            borderColor: unreadAdminCount > 0 ? '#ef4444' : '#facc15',
          }}
          title="Owner-Only Admin Notification Inbox (View Feedback & Creator Integrations)"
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
            {adminNotificationsCount}
          </span>
        </button>
      )}
    </div>
  );
};

export default React.memo(TopNavBar);
