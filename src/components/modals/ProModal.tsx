import React, { useEffect, useState } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { AppTheme, PRESET_THEMES } from '../../themes/themeEngine';
import type { RestoreProResult } from '../../services/payments';

interface ProModalProps {
  open: boolean;
  onClose: () => void;
  lockedThemeAttempt: AppTheme | null;
  onDismissLockedAttempt: () => void;
  isProMember: boolean;
  isOwner: boolean;
  proBillingCycle: 'monthly' | 'annual';
  setProBillingCycle: (cycle: 'monthly' | 'annual') => void;
  stripeCheckoutLoading: boolean;
  stripeStatusNotice: string | null;
  defaultRestoreEmail?: string;
  onStripeCheckout: (plan: 'monthly' | 'annual') => void;
  onRestoreProByEmail: (email: string) => Promise<RestoreProResult>;
  onOpenBillingPortal: () => void;
  onOpenThemeModal: () => void;
  onOpenLegalModal: (kind: 'privacy' | 'terms' | 'refund') => void;
}

const ProModal: React.FC<ProModalProps> = ({
  open,
  onClose,
  lockedThemeAttempt,
  onDismissLockedAttempt,
  isProMember,
  isOwner,
  proBillingCycle,
  setProBillingCycle,
  stripeCheckoutLoading,
  stripeStatusNotice,
  defaultRestoreEmail = '',
  onStripeCheckout,
  onRestoreProByEmail,
  onOpenBillingPortal,
  onOpenThemeModal,
  onOpenLegalModal,
}) => {
  const [showRestoreBox, setShowRestoreBox] = useState(false);
  const [restoreEmailInput, setRestoreEmailInput] = useState(defaultRestoreEmail);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreFeedback, setRestoreFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  useEffect(() => {
    if (open) {
      setRestoreFeedback(null);
      if (defaultRestoreEmail) {
        setRestoreEmailInput(prev => prev || defaultRestoreEmail);
      }
    }
  }, [open, defaultRestoreEmail]);

  if (!open) return null;

  const totalWorlds = Object.keys(PRESET_THEMES).length;

  const handleRestoreSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRestoreLoading(true);
    setRestoreFeedback(null);
    try {
      const result = await onRestoreProByEmail(restoreEmailInput);
      setRestoreFeedback({
        ok: result.status === 'active',
        text: result.message,
      });
    } finally {
      setRestoreLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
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
              Unlock all {totalWorlds}+ 4K Worlds, Persona-Reactive Orbs &amp; Priority Upgrades
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Close Pro Modal"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onClose}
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
                🔒 &ldquo;{lockedThemeAttempt.name || 'Selected World'}&rdquo; is a Pro World
              </div>
              <div style={{ fontSize: '0.78rem', color: '#e2e8f0', marginTop: '2px' }}>
                Free includes Dragon Ball Super + 1 Bonus Paid World. Upgrade for just{' '}
                <strong>{APP_CONFIG.PRO_PRICE_DISPLAY}</strong> (or{' '}
                <strong>{APP_CONFIG.PRO_ANNUAL_PRICE_DISPLAY}</strong>) to unlock all {totalWorlds}+
                worlds!
              </div>
            </div>
            <button
              type="button"
              style={{ padding: '4px 10px', fontSize: '0.72rem', flexShrink: 0 }}
              onClick={onDismissLockedAttempt}
            >
              Dismiss
            </button>
          </div>
        )}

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
              <li>Persona-Reactive 3D Orb &amp; AI Coach Chat</li>
              <li>Smart Pomodoro Timer (25/5, 50/10, 90/20 + Auto-Next)</li>
              <li>Voice-to-Task Microphone + Instant Focus Sounds</li>
              <li>Daily Focus Streak &amp; Private Guest Mode</li>
            </ul>
            <button
              type="button"
              className="outline"
              style={{ marginTop: 'auto' }}
              onClick={onClose}
            >
              Included Free
            </button>
          </div>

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
                <strong>All {totalWorlds}+ 4K Worlds &amp; Custom World Creator</strong>: Anime,
                Music, Gaming, TV &amp; Gym — including{' '}
                <em>
                  Juice WRLD 999, Blue Lock, Stranger Things, Minecraft, GTA VI, God of War,
                  Avengers, Formula 1, Solo Leveling, Demon Slayer, JJK, Iron Temple Gym
                </em>{' '}
                &amp; more!
              </li>
              <li>Every Dynamic Persona-Reactive 3D Orb &amp; Aura</li>
              <li>Spotify &amp; Apple Music Player + OneNote &amp; Calendar Sync</li>
              <li>PRO Golden Badge, Cross-Device Restore &amp; All Future Worlds</li>
            </ul>

            {isProMember ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: 'auto' }}>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenThemeModal();
                  }}
                >
                  ✨ Open All {totalWorlds}+ 4K Worlds (Pro Active)
                </button>
                {!isOwner && (
                  <button
                    type="button"
                    className="outline"
                    style={{ fontSize: '0.76rem', padding: '0.45rem' }}
                    onClick={onOpenBillingPortal}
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
                onClick={() => onStripeCheckout(proBillingCycle)}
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

        {/* Already Subscribed? 1-Click Cross-Device Restore */}
        {!isProMember && (
          <div
            style={{
              padding: '0.7rem 0.9rem',
              borderRadius: '12px',
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.1)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <button
              type="button"
              className="footer-link-btn"
              style={{
                alignSelf: 'flex-start',
                fontSize: '0.77rem',
                color: '#7dd3fc',
                textDecoration: 'underline',
              }}
              onClick={() => {
                setShowRestoreBox(prev => !prev);
                setRestoreFeedback(null);
              }}
            >
              {showRestoreBox
                ? 'Hide Restore Pro ▴'
                : 'Already upgraded on another device? Restore Pro ▾'}
            </button>

            {showRestoreBox && (
              <form
                onSubmit={handleRestoreSubmit}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
              >
                <input
                  type="email"
                  className="input-field"
                  aria-label="Email address used during Stripe checkout"
                  placeholder="Enter the email on your Stripe receipt..."
                  value={restoreEmailInput}
                  onChange={e => setRestoreEmailInput(e.target.value)}
                  required
                  style={{ flex: 1, minWidth: '200px', padding: '0.52rem 0.75rem', fontSize: '0.82rem' }}
                />
                <button
                  type="submit"
                  disabled={restoreLoading}
                  style={{ padding: '0.52rem 1rem', fontSize: '0.8rem' }}
                >
                  {restoreLoading ? 'Checking...' : '✓ Restore Pro'}
                </button>
              </form>
            )}

            {restoreFeedback && (
              <div
                role="status"
                aria-live="polite"
                style={{
                  fontSize: '0.77rem',
                  fontWeight: 600,
                  color: restoreFeedback.ok ? '#86efac' : '#fde047',
                }}
              >
                {restoreFeedback.ok ? '✓ ' : 'ℹ️ '}
                {restoreFeedback.text}
              </div>
            )}
          </div>
        )}

        {stripeStatusNotice && (
          <div
            role="status"
            aria-live="polite"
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
          🔒 <strong>Secured by Stripe</strong> • Supports Apple Pay, Google Pay &amp; Cards • Cancel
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
              onClick={() => onOpenLegalModal('refund')}
            >
              Refund Policy
            </button>
            <button
              type="button"
              className="footer-link-btn"
              style={{ textDecoration: 'underline' }}
              onClick={() => onOpenLegalModal('privacy')}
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
  );
};

export default React.memo(ProModal);
