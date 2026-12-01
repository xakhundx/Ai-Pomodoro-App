import React, { useState } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import {
  CloudSyncSnapshot,
  decodePortableSyncCode,
  encodePortableSyncCode,
  isCloudSyncConfigured,
} from '../../services/cloudSync';
import { PRESET_THEMES } from '../../themes/themeEngine';
import type { UserProfile } from '../../types/app';

interface AccountModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  assistantName: string;
  isOwner: boolean;
  isProMember: boolean;
  claimedBonusThemeId: string | null;
  a11yLargeText: boolean;
  setA11yLargeText: React.Dispatch<React.SetStateAction<boolean>>;
  a11yHighContrast: boolean;
  setA11yHighContrast: React.Dispatch<React.SetStateAction<boolean>>;
  a11yReduceMotion: boolean;
  setA11yReduceMotion: React.Dispatch<React.SetStateAction<boolean>>;
  nicknameInput: string;
  setNicknameInput: (val: string) => void;
  syncPinInput: string;
  setSyncPinInput: (val: string) => void;
  gmailInput: string;
  setGmailInput: (val: string) => void;
  cloudSyncStatus: 'local' | 'syncing' | 'synced' | 'error';
  onSaveProfile: (e: React.FormEvent) => void;
  buildCurrentSyncSnapshot: () => CloudSyncSnapshot;
  onApplySyncedSnapshot: (snap: CloudSyncSnapshot, bannerLabel: string) => void;
  onOpenPro: () => void;
  onOpenBillingPortal: () => void;
  onSignOut: () => void;
  onOpenShortcuts: () => void;
}

const AccountModal: React.FC<AccountModalProps> = ({
  open,
  onClose,
  userProfile,
  assistantName,
  isOwner,
  isProMember,
  claimedBonusThemeId,
  a11yLargeText,
  setA11yLargeText,
  a11yHighContrast,
  setA11yHighContrast,
  a11yReduceMotion,
  setA11yReduceMotion,
  nicknameInput,
  setNicknameInput,
  syncPinInput,
  setSyncPinInput,
  gmailInput,
  setGmailInput,
  cloudSyncStatus,
  onSaveProfile,
  buildCurrentSyncSnapshot,
  onApplySyncedSnapshot,
  onOpenPro,
  onOpenBillingPortal,
  onSignOut,
  onOpenShortcuts,
}) => {
  const [portableSyncCodeInput, setPortableSyncCodeInput] = useState('');
  const [portableSyncFeedback, setPortableSyncFeedback] = useState('');
  const [showManualTransferInput, setShowManualTransferInput] = useState(false);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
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
            onClick={onClose}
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
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 800, color: '#f8fafc' }}>
              ♿ Easy Reading &amp; Accessibility
            </span>
            <button
              type="button"
              className="footer-link-btn"
              style={{ fontSize: '0.73rem', color: '#7dd3fc', textDecoration: 'underline' }}
              onClick={() => {
                onClose();
                onOpenShortcuts();
              }}
            >
              ⌨️ Keyboard Shortcuts
            </button>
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

        <form onSubmit={onSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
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
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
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
            Tap below to send yourself a magic link (via text, WhatsApp, or email). Open that link on
            your phone or tablet and all your tasks &amp; streaks appear instantly!
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              style={{ flex: 1, fontSize: '0.8rem', padding: '0.58rem 0.85rem' }}
              onClick={async () => {
                const code = encodePortableSyncCode(buildCurrentSyncSnapshot());
                const syncUrl = `${window.location.origin}${window.location.pathname}?sync=${encodeURIComponent(
                  code
                )}`;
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
            style={{
              alignSelf: 'flex-start',
              fontSize: '0.75rem',
              color: '#7dd3fc',
              textDecoration: 'underline',
            }}
            onClick={() => setShowManualTransferInput(prev => !prev)}
          >
            {showManualTransferInput
              ? 'Hide paste box ▴'
              : 'Have a link from another device? Paste it here ▾'}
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
                    setPortableSyncFeedback(
                      '⚠️ That link does not look right. Try copying a fresh Magic Link from your other device.'
                    );
                    return;
                  }
                  onApplySyncedSnapshot(decoded, `☁️ Loaded ${decoded.tasks.length} tasks & streak!`);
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
                onClose();
                onOpenPro();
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
                onClick={onOpenBillingPortal}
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
            onClick={onSignOut}
          >
            🚪 Sign Out / Switch Account
          </button>
        </div>
      </div>
    </div>
  );
};

export default React.memo(AccountModal);
