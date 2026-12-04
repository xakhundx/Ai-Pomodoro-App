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

const CheckIcon = () => (
  <svg
    className="studio-check-icon"
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    aria-hidden="true"
  >
    <path d="M5 13l4 4L19 7" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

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
        style={{ maxWidth: '660px', gap: '1.1rem' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
          <div>
            <h2 style={{ fontSize: '1.3rem', fontWeight: 700, margin: 0 }}>Focus Arena Pro</h2>
            <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginTop: '3px', fontWeight: 400 }}>
              Unlock all {totalWorlds}+ 4K worlds, character-reactive 3D orbs, and custom worlds.
            </div>
          </div>
          <button
            type="button"
            className="studio-icon-close"
            aria-label="Close Pro Modal"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        {lockedThemeAttempt && !isProMember && !isOwner && (
          <div
            style={{
              padding: '0.78rem 0.95rem',
              borderRadius: '12px',
              background: 'rgba(255, 255, 255, 0.04)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
              {lockedThemeAttempt.orbImageUrl && (
                <span
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '50%',
                    backgroundImage: `url(${lockedThemeAttempt.orbImageUrl})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    border: '1px solid rgba(255,255,255,0.2)',
                    flexShrink: 0,
                  }}
                />
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, color: '#f8fafc', fontSize: '0.86rem' }}>
                  {lockedThemeAttempt.name || 'Selected World'} is included with Pro
                </div>
                <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '2px' }}>
                  Free includes Dragon Ball Super plus 1 starter world. Upgrade for{' '}
                  {APP_CONFIG.PRO_PRICE_DISPLAY} or {APP_CONFIG.PRO_ANNUAL_PRICE_DISPLAY} for full access.
                </div>
              </div>
            </div>
            <button
              type="button"
              className="studio-icon-close"
              aria-label="Dismiss world notice"
              onClick={onDismissLockedAttempt}
            >
              ✕
            </button>
          </div>
        )}

        <div className="studio-segmented" role="tablist" aria-label="Billing period">
          <button
            type="button"
            role="tab"
            aria-selected={proBillingCycle === 'monthly'}
            className={`studio-seg-btn ${proBillingCycle === 'monthly' ? 'active' : ''}`}
            onClick={() => setProBillingCycle('monthly')}
          >
            Monthly
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={proBillingCycle === 'annual'}
            className={`studio-seg-btn ${proBillingCycle === 'annual' ? 'active' : ''}`}
            onClick={() => setProBillingCycle('annual')}
          >
            <span>Annual</span>
            <span
              style={{
                fontSize: '0.66rem',
                fontWeight: 600,
                color: '#4ade80',
                background: 'rgba(34, 197, 94, 0.14)',
                padding: '1px 6px',
                borderRadius: '999px',
              }}
            >
              Save 37%
            </span>
          </button>
        </div>

        <div className="pricing-grid">
          <div className="studio-plan-card">
            <div style={{ fontSize: '0.76rem', color: '#94a3b8', fontWeight: 600 }}>Free</div>
            <div style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
              $0{' '}
              <span style={{ fontSize: '0.82rem', fontWeight: 400, color: '#94a3b8' }}>forever</span>
            </div>
            <ul className="studio-check-list">
              <li>
                <CheckIcon />
                <span>
                  <strong style={{ color: '#f8fafc' }}>2 full 4K worlds</strong> — Dragon Ball Super
                  plus 1 starter world of your choice
                </span>
              </li>
              <li>
                <CheckIcon />
                <span>Interactive 3D orb &amp; in-character AI coach</span>
              </li>
              <li>
                <CheckIcon />
                <span>Pomodoro timer (25/5, 50/10, 90/20 + auto-advance)</span>
              </li>
              <li>
                <CheckIcon />
                <span>Voice dictation, focus soundscapes &amp; streaks</span>
              </li>
              <li>
                <CheckIcon />
                <span>Local privacy mode — no account required</span>
              </li>
            </ul>
            <button
              type="button"
              className="studio-btn-ghost"
              style={{ marginTop: 'auto' }}
              onClick={onClose}
            >
              Current Free Plan
            </button>
          </div>

          <div className="studio-plan-card featured">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.76rem', color: '#f8fafc', fontWeight: 600 }}>
                Pro {isProMember ? '· Active' : ''}
              </span>
              {!isProMember && (
                <span
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 600,
                    color: '#e2e8f0',
                    background: 'rgba(255, 255, 255, 0.1)',
                    border: '1px solid rgba(255, 255, 255, 0.14)',
                    padding: '2px 8px',
                    borderRadius: '999px',
                  }}
                >
                  All Access
                </span>
              )}
            </div>
            <div style={{ fontSize: '1.75rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
              {proBillingCycle === 'annual' ? (
                <>
                  $14.99{' '}
                  <span style={{ fontSize: '0.82rem', fontWeight: 400, color: '#94a3b8' }}>
                    / year
                  </span>
                </>
              ) : (
                <>
                  $1.99{' '}
                  <span style={{ fontSize: '0.82rem', fontWeight: 400, color: '#94a3b8' }}>
                    / month
                  </span>
                </>
              )}
            </div>
            <ul className="studio-check-list" style={{ color: '#e2e8f0' }}>
              <li>
                <CheckIcon />
                <span>
                  <strong style={{ color: '#ffffff' }}>All {totalWorlds}+ 4K worlds</strong> across
                  anime, gaming, music, TV &amp; gym — plus custom world creator
                </span>
              </li>
              <li>
                <CheckIcon />
                <span>Every character-reactive 3D orb &amp; color aura</span>
              </li>
              <li>
                <CheckIcon />
                <span>Spotify, Apple Music, OneNote &amp; Calendar sync</span>
              </li>
              <li>
                <CheckIcon />
                <span>Cross-device restore &amp; every future world release</span>
              </li>
            </ul>

            {isProMember ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: 'auto' }}>
                <button
                  type="button"
                  className="studio-btn-primary"
                  onClick={() => {
                    onClose();
                    onOpenThemeModal();
                  }}
                >
                  Browse All {totalWorlds}+ Worlds
                </button>
                {!isOwner && (
                  <button
                    type="button"
                    className="studio-btn-ghost"
                    style={{ fontSize: '0.76rem', padding: '0.45rem' }}
                    onClick={onOpenBillingPortal}
                  >
                    Manage or cancel subscription
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                className="studio-btn-primary"
                disabled={stripeCheckoutLoading}
                style={{ marginTop: 'auto' }}
                onClick={() => onStripeCheckout(proBillingCycle)}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>
                  {stripeCheckoutLoading
                    ? 'Opening Stripe Checkout...'
                    : proBillingCycle === 'annual'
                    ? 'Continue with Stripe ($14.99/yr)'
                    : 'Continue with Stripe ($1.99/mo)'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Cross-Device Subscription Restore */}
        {!isProMember && (
          <div
            style={{
              padding: '0.68rem 0.9rem',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.025)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            <button
              type="button"
              className="studio-disclosure-btn"
              onClick={() => {
                setShowRestoreBox(prev => !prev);
                setRestoreFeedback(null);
              }}
            >
              <span>{showRestoreBox ? '▾' : '▸'}</span>
              <span>Already subscribed on another device? Restore Pro</span>
            </button>

            {showRestoreBox && (
              <form
                onSubmit={handleRestoreSubmit}
                style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
              >
                <input
                  type="email"
                  className="studio-input"
                  aria-label="Email address used during Stripe checkout"
                  placeholder="Email used on your Stripe receipt"
                  value={restoreEmailInput}
                  onChange={e => setRestoreEmailInput(e.target.value)}
                  required
                  style={{ flex: 1, minWidth: '200px', padding: '0.52rem 0.75rem', fontSize: '0.82rem' }}
                />
                <button
                  type="submit"
                  className="studio-btn-primary"
                  disabled={restoreLoading}
                  style={{ width: 'auto', padding: '0.52rem 1rem', fontSize: '0.8rem' }}
                >
                  {restoreLoading ? 'Checking...' : 'Restore'}
                </button>
              </form>
            )}

            {restoreFeedback && (
              <div
                role="status"
                aria-live="polite"
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 500,
                  color: restoreFeedback.ok ? '#86efac' : '#fde047',
                }}
              >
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
              background: 'rgba(56, 189, 248, 0.1)',
              border: '1px solid rgba(56, 189, 248, 0.3)',
              color: '#bae6fd',
              fontSize: '0.78rem',
            }}
          >
            {stripeStatusNotice}
          </div>
        )}

        <div className="studio-trust-foot" style={{ flexWrap: 'wrap', gap: '6px 10px' }}>
          <span>Secured by Stripe</span>
          <span>·</span>
          <span>Apple Pay, Google Pay &amp; cards</span>
          <span>·</span>
          <span>Cancel anytime</span>
          <span>·</span>
          <span>7-day refund guarantee</span>
        </div>

        <div
          style={{
            paddingTop: '0.7rem',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            fontSize: '0.75rem',
            color: '#94a3b8',
          }}
        >
          <span>
            Built by <strong style={{ color: '#e2e8f0', fontWeight: 600 }}>{APP_CONFIG.OWNER_NAME}</strong>
          </span>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => onOpenLegalModal('refund')}
            >
              Refund Policy
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => onOpenLegalModal('privacy')}
            >
              Privacy
            </button>
            <button
              type="button"
              className="footer-link-btn"
              onClick={() => onOpenLegalModal('terms')}
            >
              Terms
            </button>
            <a
              href={APP_CONFIG.OWNER_LINKEDIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: '#cbd5e1', fontWeight: 500, textDecoration: 'none' }}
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
