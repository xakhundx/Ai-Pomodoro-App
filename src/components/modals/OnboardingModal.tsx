import React from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { PRESET_THEMES } from '../../themes/themeEngine';
import type { UserProfile } from '../../types/app';

interface OnboardingModalProps {
  open: boolean;
  userProfile: UserProfile | null;
  nicknameInput: string;
  setNicknameInput: (val: string) => void;
  syncPinInput: string;
  setSyncPinInput: (val: string) => void;
  onboardingBonusChoice: string;
  setOnboardingBonusChoice: (id: string) => void;
  setThemePromptInput: (val: string) => void;
  onboardingError: string;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onQuickGuestStart: () => void;
}

const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  userProfile,
  nicknameInput,
  setNicknameInput,
  syncPinInput,
  setSyncPinInput,
  onboardingBonusChoice,
  setOnboardingBonusChoice,
  setThemePromptInput,
  onboardingError,
  onClose,
  onSubmit,
  onQuickGuestStart,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop">
      <form
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Welcome to Focus Arena"
        onSubmit={onSubmit}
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
              onClick={onClose}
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
              (Optional — use the same Username + PIN on phone &amp; laptop to sync tasks &amp; streaks!)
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
          <div
            style={{
              display: 'flex',
              gap: '6px',
              flexWrap: 'wrap',
              marginTop: '2px',
              maxHeight: '108px',
              overflowY: 'auto',
              padding: '2px 4px 2px 0',
            }}
          >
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
            🚀 Claim Free Bonus &amp; Launch{' '}
            {PRESET_THEMES[onboardingBonusChoice]?.name || 'Focus Arena'}
          </button>
          <button
            type="button"
            className="outline"
            style={{ width: '100%', padding: '0.7rem', fontSize: '0.86rem' }}
            onClick={onQuickGuestStart}
          >
            ⚡ Quick Start as Guest (No Email Needed)
          </button>
        </div>
      </form>
    </div>
  );
};

export default React.memo(OnboardingModal);
