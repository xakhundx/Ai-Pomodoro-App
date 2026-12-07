import React from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { isCloudSyncConfigured, LiveOnlineUser } from '../../services/cloudSync';
import { AppTheme, PRESET_THEMES } from '../../themes/themeEngine';
import type { FocusMetrics } from '../../types/app';

/* ==================== ACHIEVEMENTS MODAL ==================== */
interface AchievementsModalProps {
  open: boolean;
  onClose: () => void;
  activeTheme: AppTheme;
  powerLevel: number;
  unlockedAchievementIds: string[];
}

export const AchievementsModal: React.FC<AchievementsModalProps> = React.memo(
  ({ open, onClose, activeTheme, powerLevel, unlockedAchievementIds }) => {
    if (!open) return null;
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-card"
          role="dialog"
          aria-modal="true"
          aria-label="Power Milestones and Achievements"
          onClick={e => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>🏆 Power Milestones &amp; Queue</h2>
            <button
              type="button"
              className="outline"
              aria-label="Close Achievements"
              style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
              onClick={onClose}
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
    );
  }
);

/* ==================== LIVE ONLINE USERS MODAL ==================== */
interface UsersModalProps {
  open: boolean;
  onClose: () => void;
  liveOnlineUsers: LiveOnlineUser[];
  visitorId: string;
}

export const UsersModal: React.FC<UsersModalProps> = React.memo(
  ({ open, onClose, liveOnlineUsers, visitorId }) => {
    if (!open) return null;
    return (
      <div className="modal-backdrop" onClick={onClose}>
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
              onClick={onClose}
            >
              ✕
            </button>
          </div>

          <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
            Privacy-first live counter — only people currently online appear here, using usernames
            only (never emails).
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
    );
  }
);

/* ==================== FEEDBACK + SURVEY MODALS ==================== */
export interface FeedbackBannerStatus {
  kind: 'success' | 'fallback';
  text: string;
  mailtoHref?: string;
}

interface FeedbackModalsProps {
  showFeedbackModal: boolean;
  onCloseFeedback: () => void;
  showGoogleSurveyModal: boolean;
  onCloseSurvey: () => void;
  onOpenSurveyFromFeedback: () => void;
  feedbackRating: number;
  setFeedbackRating: (val: number) => void;
  feedbackEmail: string;
  setFeedbackEmail: (val: string) => void;
  feedbackMessage: string;
  setFeedbackMessage: (val: string) => void;
  feedbackSubmitting: boolean;
  feedbackStatus: FeedbackBannerStatus | null;
  onFeedbackSubmit: (e: React.FormEvent) => void;
  surveyRating: number;
  setSurveyRating: (val: number) => void;
  surveyFavTheme: string;
  setSurveyFavTheme: (val: string) => void;
  surveyThemeRequest: string;
  setSurveyThemeRequest: (val: string) => void;
  surveyComments: string;
  setSurveyComments: (val: string) => void;
  surveySubmitting: boolean;
  surveyStatus: FeedbackBannerStatus | null;
  onSurveySubmit: (e: React.FormEvent) => void;
}

export const FeedbackModals: React.FC<FeedbackModalsProps> = React.memo(
  ({
    showFeedbackModal,
    onCloseFeedback,
    showGoogleSurveyModal,
    onCloseSurvey,
    onOpenSurveyFromFeedback,
    feedbackRating,
    setFeedbackRating,
    feedbackEmail,
    setFeedbackEmail,
    feedbackMessage,
    setFeedbackMessage,
    feedbackSubmitting,
    feedbackStatus,
    onFeedbackSubmit,
    surveyRating,
    setSurveyRating,
    surveyFavTheme,
    setSurveyFavTheme,
    surveyThemeRequest,
    setSurveyThemeRequest,
    surveyComments,
    setSurveyComments,
    surveySubmitting,
    surveyStatus,
    onSurveySubmit,
  }) => (
    <>
      {showFeedbackModal && (
        <div className="modal-backdrop" onClick={onCloseFeedback}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="App Feedback"
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2>💬 App Feedback</h2>
              <button
                type="button"
                className="outline"
                aria-label="Close Feedback"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={onCloseFeedback}
              >
                ✕
              </button>
            </div>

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
                inbox).
              </span>
              <button type="button" onClick={onOpenSurveyFromFeedback}>
                📝 Open Full Feedback Form ↗
              </button>
            </div>

            <form
              onSubmit={onFeedbackSubmit}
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
              <input
                type="email"
                className="input-field"
                placeholder="Your email (optional — only if you want a reply)"
                value={feedbackEmail}
                onChange={e => setFeedbackEmail(e.target.value)}
                autoComplete="email"
                style={{ padding: '0.55rem 0.75rem', fontSize: '0.8rem' }}
              />
              <textarea
                className="input-field"
                rows={3}
                placeholder="What themes, personas, or features would you like to see next?"
                value={feedbackMessage}
                onChange={e => setFeedbackMessage(e.target.value)}
                required
              />
              <button type="submit" disabled={feedbackSubmitting}>
                {feedbackSubmitting ? 'Sending Feedback...' : 'Send Instant Feedback'}
              </button>
              {feedbackStatus && (
                <div
                  role="status"
                  style={{
                    color: feedbackStatus.kind === 'success' ? '#4ade80' : '#fde047',
                    background:
                      feedbackStatus.kind === 'success'
                        ? 'rgba(34, 197, 94, 0.1)'
                        : 'rgba(250, 204, 21, 0.1)',
                    border:
                      feedbackStatus.kind === 'success'
                        ? '1px solid rgba(74, 222, 128, 0.35)'
                        : '1px solid rgba(250, 204, 21, 0.35)',
                    borderRadius: '10px',
                    padding: '0.65rem 0.75rem',
                    fontSize: '0.8rem',
                    textAlign: 'center',
                    fontWeight: 600,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    alignItems: 'center',
                  }}
                >
                  <span>{feedbackStatus.text}</span>
                  {feedbackStatus.mailtoHref && (
                    <a
                      href={feedbackStatus.mailtoHref}
                      className="outline"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '0.4rem 0.85rem',
                        borderRadius: '8px',
                        textDecoration: 'none',
                        color: '#fff',
                        border: '1px solid rgba(255,255,255,0.28)',
                        background: 'rgba(255,255,255,0.08)',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                      }}
                    >
                      ✉️ Open Email App to Send Directly
                    </a>
                  )}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {showGoogleSurveyModal && (
        <div className="modal-backdrop" onClick={onCloseSurvey}>
          <form
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Official Feedback Survey Form"
            style={{ maxWidth: '560px', borderTop: '6px solid var(--primary)' }}
            onClick={e => e.stopPropagation()}
            onSubmit={onSurveySubmit}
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
                aria-label="Close Survey Form"
                style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
                onClick={onCloseSurvey}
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
                {Object.values(PRESET_THEMES).map(preset => (
                  <option key={preset.id} value={preset.name}>
                    {preset.badge} {preset.name}
                  </option>
                ))}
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
                placeholder="e.g., Bleach, Chainsaws, Valorant, Star Wars..."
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

            <input
              type="email"
              className="input-field"
              placeholder="Your email (optional — only if you want a reply)"
              value={feedbackEmail}
              onChange={e => setFeedbackEmail(e.target.value)}
              autoComplete="email"
              style={{ padding: '0.55rem 0.75rem', fontSize: '0.8rem' }}
            />

            <button type="submit" style={{ width: '100%' }} disabled={surveySubmitting}>
              {surveySubmitting
                ? 'Sending Feedback Form...'
                : `📨 Submit Feedback Form to ${APP_CONFIG.OWNER_NAME}`}
            </button>
            {surveyStatus && (
              <div
                role="status"
                style={{
                  color: surveyStatus.kind === 'success' ? '#4ade80' : '#fde047',
                  background:
                    surveyStatus.kind === 'success'
                      ? 'rgba(34, 197, 94, 0.1)'
                      : 'rgba(250, 204, 21, 0.1)',
                  border:
                    surveyStatus.kind === 'success'
                      ? '1px solid rgba(74, 222, 128, 0.35)'
                      : '1px solid rgba(250, 204, 21, 0.35)',
                  borderRadius: '10px',
                  padding: '0.65rem 0.75rem',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '8px',
                  alignItems: 'center',
                }}
              >
                <span>{surveyStatus.text}</span>
                {surveyStatus.mailtoHref && (
                  <a
                    href={surveyStatus.mailtoHref}
                    className="outline"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '0.4rem 0.85rem',
                      borderRadius: '8px',
                      textDecoration: 'none',
                      color: '#fff',
                      border: '1px solid rgba(255,255,255,0.28)',
                      background: 'rgba(255,255,255,0.08)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                    }}
                  >
                    ✉️ Open Email App to Send Directly
                  </a>
                )}
              </div>
            )}
          </form>
        </div>
      )}
    </>
  )
);

/* ==================== REMINDER & CALENDAR/ONENOTE SYNC MODAL ==================== */
interface ReminderSyncModalProps {
  open: boolean;
  onClose: () => void;
  sessionReminderText: string;
  reminderDraftInput: string;
  setReminderDraftInput: (val: string) => void;
  reminderConfirmMsg: string;
  syncSuccessMsg: string;
  onSaveReminder: (closeAfter: boolean) => void;
  onClearReminder: () => void;
  onGoogleCalendarSync: () => void;
  onDownloadIcsCalendar: () => void;
  onOneNoteSync: () => void;
}

export const ReminderSyncModal: React.FC<ReminderSyncModalProps> = React.memo(
  ({
    open,
    onClose,
    sessionReminderText,
    reminderDraftInput,
    setReminderDraftInput,
    reminderConfirmMsg,
    syncSuccessMsg,
    onSaveReminder,
    onClearReminder,
    onGoogleCalendarSync,
    onDownloadIcsCalendar,
    onOneNoteSync,
  }) => {
    if (!open) return null;
    return (
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal-card"
          role="dialog"
          aria-modal="true"
          aria-label="Post-Session Reminder and Calendar Sync"
          onClick={e => e.stopPropagation()}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2>⏰ Post-Session Reminder &amp; Sync</h2>
            <button
              type="button"
              className="outline"
              aria-label="Close Reminder and Sync"
              style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
              onClick={onClose}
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
                if (e.key === 'Enter') onSaveReminder(false);
              }}
            />
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                style={{ flex: 1, padding: '0.65rem' }}
                onClick={() => onSaveReminder(true)}
              >
                ✓ Set Reminder &amp; Done
              </button>
              {sessionReminderText && (
                <button
                  type="button"
                  className="danger-btn"
                  style={{ padding: '0.65rem 1rem' }}
                  onClick={onClearReminder}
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
              2. Calendar &amp; Microsoft OneNote Integration:
            </label>
            <button type="button" onClick={onGoogleCalendarSync}>
              📅 Add Focus Block &amp; Tasks to Google Calendar ↗
            </button>
            <button type="button" className="outline" onClick={onDownloadIcsCalendar}>
              📆 Export Session to Outlook / Apple Calendar (.ics)
            </button>
            <button type="button" className="outline" onClick={onOneNoteSync}>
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
    );
  }
);

/* ==================== FOCUS STATS & STREAK MODAL ==================== */
interface StatsModalProps {
  open: boolean;
  onClose: () => void;
  focusMetrics: FocusMetrics;
}

export const StatsModal: React.FC<StatsModalProps> = React.memo(({ open, onClose, focusMetrics }) => {
  if (!open) return null;
  const maxMins = Math.max(25, ...focusMetrics.last7Days.map(d => d.minutes));

  return (
    <div className="modal-backdrop" onClick={onClose}>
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
            <h2>📊 Focus Analytics &amp; Streak</h2>
            <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '2px' }}>
              Track your daily study momentum &amp; consistency
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Close Focus Stats"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px' }}>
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
            {focusMetrics.last7Days.map(day => {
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
                  <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>{day.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
});

/* ==================== LEGAL POLICY MODAL ==================== */
interface LegalModalProps {
  kind: null | 'privacy' | 'terms' | 'refund';
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = React.memo(({ kind, onClose }) => {
  if (!kind) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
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
            {kind === 'privacy'
              ? '🔒 Privacy Policy'
              : kind === 'terms'
              ? '📄 Terms of Service'
              : '💳 Refund & Cancellation Policy'}
          </h2>
          <button
            type="button"
            className="outline"
            aria-label="Close Policy"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>
        <div
          style={{
            fontSize: '0.84rem',
            color: '#cbd5e1',
            lineHeight: 1.6,
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          {kind === 'privacy' && (
            <>
              <p style={{ margin: 0 }}>
                <strong>No Email Required:</strong> You can use Focus Arena completely in Guest Mode.
                Tasks, Power Level, study streaks, and preferences are stored safely on your device.
              </p>
              <p style={{ margin: 0 }}>
                <strong>Voice-to-Task Microphone:</strong> Your voice is converted to text privately
                right on your device — audio is never recorded or stored on our servers.
              </p>
              <p style={{ margin: 0 }}>
                <strong>Payments:</strong> All Pro subscriptions are processed securely by{' '}
                <strong>Stripe</strong>. Focus Arena never sees or stores your credit card number.
              </p>
            </>
          )}
          {kind === 'terms' && (
            <>
              <p style={{ margin: 0 }}>
                Focus Arena is a personal study and productivity workspace provided on an
                as-available basis. Free accounts receive Dragon Ball Super plus 1 permanent bonus
                theme of their choice.
              </p>
              <p style={{ margin: 0 }}>
                Pro subscriptions ({APP_CONFIG.PRO_PRICE_DISPLAY} or{' '}
                {APP_CONFIG.PRO_ANNUAL_PRICE_DISPLAY}) unlock all themes and productivity docks and
                renew automatically until cancelled.
              </p>
            </>
          )}
          {kind === 'refund' && (
            <>
              <p style={{ margin: 0 }}>
                <strong>Cancel Anytime in 1 Click:</strong> Cancel your Pro subscription at any time
                via the Stripe Billing Portal in your Account menu — no lock-in and no cancellation
                fees.
              </p>
              <p style={{ margin: 0 }}>
                <strong>7-Day Happiness Guarantee:</strong> Not satisfied within 7 days of
                subscribing? Email <strong>{APP_CONFIG.OWNER_EMAIL}</strong> with your Stripe
                receipt for a full, no-questions-asked refund.
              </p>
            </>
          )}
        </div>
        <button type="button" onClick={onClose}>
          Got It
        </button>
      </div>
    </div>
  );
});

/* ==================== ACCESSIBLE KEYBOARD SHORTCUTS HELP MODAL ==================== */
interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = React.memo(({ open, onClose }) => {
  if (!open) return null;

  const shortcuts = [
    { key: 'Space', desc: 'Start or pause the Pomodoro timer' },
    { key: 'P', desc: 'Toggle Task Privacy Screen (blur / reveal tasks)' },
    { key: 'E', desc: 'Toggle Expanded Wide Task Bar view' },
    { key: 'Esc', desc: 'Close any open popup, Music dock, or Expanded Task view' },
    { key: '?', desc: 'Open or close this Keyboard Shortcuts guide' },
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard Shortcuts"
        style={{ maxWidth: '460px' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>⌨️ Keyboard Shortcuts</h2>
            <div style={{ fontSize: '0.75rem', color: 'var(--accent)', marginTop: '2px' }}>
              Works anytime you are not typing in a text box
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Close Keyboard Shortcuts"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {shortcuts.map(item => (
            <div
              key={item.key}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                padding: '0.7rem 0.9rem',
                borderRadius: '12px',
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              <span style={{ fontSize: '0.85rem', color: '#e2e8f0' }}>{item.desc}</span>
              <kbd className="shortcut-kbd-lg">{item.key}</kbd>
            </div>
          ))}
        </div>

        <button type="button" onClick={onClose}>
          Got It
        </button>
      </div>
    </div>
  );
});
