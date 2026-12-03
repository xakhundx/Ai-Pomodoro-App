import React, { useState } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import { resetCoachEndpointCache } from '../../services/gemini';
import { resolveBackendOrigin } from '../../services/payments';
import { getSpotifyRedirectUri } from '../../services/spotifyAuth';
import type { AdminNotification } from '../../types/app';

interface AdminInboxModalProps {
  open: boolean;
  isOwner: boolean;
  onClose: () => void;
  adminNotifications: AdminNotification[];
  onExportUsersCsv: () => void;
  spotifyClientId: string;
  setSpotifyClientId: (val: string) => void;
  supabaseUrlInput: string;
  setSupabaseUrlInput: (val: string) => void;
  supabaseAnonInput: string;
  setSupabaseAnonInput: (val: string) => void;
  stripeCheckoutUrl: string;
  setStripeCheckoutUrl: (val: string) => void;
  stripeAnnualUrl: string;
  setStripeAnnualUrl: (val: string) => void;
  stripePortalUrl: string;
  setStripePortalUrl: (val: string) => void;
  webhookUrl: string;
  setWebhookUrl: (val: string) => void;
  apiBaseUrl: string;
  setApiBaseUrl: (val: string) => void;
  coachApiUrl: string;
  setCoachApiUrl: (val: string) => void;
}

const AdminInboxModal: React.FC<AdminInboxModalProps> = ({
  open,
  isOwner,
  onClose,
  adminNotifications,
  onExportUsersCsv,
  spotifyClientId,
  setSpotifyClientId,
  supabaseUrlInput,
  setSupabaseUrlInput,
  supabaseAnonInput,
  setSupabaseAnonInput,
  stripeCheckoutUrl,
  setStripeCheckoutUrl,
  stripeAnnualUrl,
  setStripeAnnualUrl,
  stripePortalUrl,
  setStripePortalUrl,
  webhookUrl,
  setWebhookUrl,
  apiBaseUrl,
  setApiBaseUrl,
  coachApiUrl,
  setCoachApiUrl,
}) => {
  const [adminInboxTab, setAdminInboxTab] = useState<'inbox' | 'setup'>('inbox');
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  if (!isOwner || !open) return null;

  const backendActive = resolveBackendOrigin() !== null;
  const hasStripeLinks = Boolean(stripeCheckoutUrl.trim() || stripeAnnualUrl.trim());
  const hasSupabase = Boolean(supabaseUrlInput.trim() && supabaseAnonInput.trim());
  const hasSpotify = Boolean(spotifyClientId.trim());

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Owner Admin Panel"
        style={{ maxWidth: '640px' }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>👑 Owner Admin Panel</h2>
            <div style={{ fontSize: '0.75rem', color: '#fde047', marginTop: '2px' }}>
              Private to {APP_CONFIG.OWNER_NAME} ({APP_CONFIG.OWNER_EMAIL}) — never shown to regular
              users
            </div>
          </div>
          <button
            type="button"
            className="outline"
            aria-label="Close Owner Admin Panel"
            style={{ padding: '0.3rem 0.65rem', fontSize: '0.8rem' }}
            onClick={onClose}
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
            ⚙️ Creator Integrations &amp; Launch
          </button>
        </div>

        {adminInboxTab === 'inbox' ? (
          <>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Feedback &amp; survey responses appear here and forward to{' '}
                <strong>{APP_CONFIG.OWNER_EMAIL}</strong>.
              </p>
              <button
                type="button"
                className="outline"
                style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem' }}
                onClick={onExportUsersCsv}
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
                  No notifications yet. Test submitting a 5-star rating or survey form to see it pop
                  up here!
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
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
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
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              maxHeight: '430px',
              overflowY: 'auto',
              paddingRight: '4px',
            }}
          >
            {/* Creator Launch & Monetization Readiness Checklist */}
            <div
              style={{
                padding: '0.8rem 0.9rem',
                borderRadius: '12px',
                background: 'rgba(34, 197, 94, 0.08)',
                border: '1px solid rgba(74, 222, 128, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '5px',
                fontSize: '0.75rem',
              }}
            >
              <div style={{ fontWeight: 800, color: '#86efac', fontSize: '0.8rem' }}>
                🚀 Launch &amp; Monetization Readiness
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', color: '#e2e8f0' }}>
                <span>{backendActive ? '✅' : '⚠️'} Vercel API Backend</span>
                <span>{backendActive || hasStripeLinks ? '✅' : '⚠️'} Stripe Pro Checkout</span>
                <span>{hasSupabase ? '✅' : '⚠️'} Supabase Cloud Sync</span>
                <span>{hasSpotify ? '✅' : '⚠️'} Spotify 1-Click Login</span>
              </div>
              <div style={{ color: '#cbd5e1', fontSize: '0.71rem', lineHeight: 1.4 }}>
                Tip: Deploying this repo on <strong>Vercel</strong> (free tier) activates{' '}
                <code>/api/coach</code> (Gemini 2.5 Flash), <code>/api/create-checkout-session</code>,{' '}
                <code>/api/stripe-webhook</code>, and 1-click Pro Restore automatically!
              </div>
            </div>

            {/* 1. Unified Vercel Backend Origin (Powers AI Coach + Verified Stripe Payments!) */}
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '12px',
                background: 'rgba(168, 85, 247, 0.08)',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#e9d5ff' }}>
                🌐 Vercel Backend URL (Gemini AI Coach + Live Stripe Verification)
              </div>
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                When deployed directly on Vercel, leave blank (same-origin <code>/api/*</code> is
                used automatically). If serving frontend on GitHub Pages, paste your Vercel app
                origin below (or set <code>APP_CONFIG.API_BASE_URL</code>) to power BOTH live Gemini
                2.5 Flash coaching and verified Stripe checkout!
              </div>
              <input
                type="url"
                className="input-field"
                placeholder="Vercel Backend Origin (e.g. https://focus-arena.vercel.app)"
                value={apiBaseUrl}
                onChange={e => {
                  setApiBaseUrl(e.target.value);
                  localStorage.setItem('pomodoro-api-base-url', e.target.value);
                  resetCoachEndpointCache();
                }}
                style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
              />
              <input
                type="url"
                className="input-field"
                placeholder="Optional custom /api/coach override URL"
                value={coachApiUrl}
                onChange={e => {
                  setCoachApiUrl(e.target.value);
                  localStorage.setItem('pomodoro-coach-api-url', e.target.value);
                  resetCoachEndpointCache();
                }}
                style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
              />
            </div>

            {/* 2. Spotify 1-Click Login Integration */}
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '12px',
                background: 'rgba(29, 185, 84, 0.08)',
                border: '1px solid rgba(29, 185, 84, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#86efac' }}>
                🎧 1-Click Spotify Login (For All Users)
              </div>
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                Add your single Spotify App Client ID (from{' '}
                <code>developer.spotify.com/dashboard</code>) so normal users see a green{' '}
                <strong>&ldquo;Log in with Spotify&rdquo;</strong> button!
              </div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontSize: '0.7rem',
                  color: '#cbd5e1',
                }}
              >
                <span>
                  Redirect URI: <code>{getSpotifyRedirectUri()}</code>
                </span>
                <button
                  type="button"
                  className="task-action-btn"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(getSpotifyRedirectUri())
                      .then(() => {
                        setCopiedRedirectUri(true);
                        setTimeout(() => setCopiedRedirectUri(false), 2000);
                      })
                      .catch(() => {});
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

            {/* 3. Supabase Cloud Sync & Live Online Counter */}
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '12px',
                background: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#bae6fd' }}>
                ☁️ Cloud Sync &amp; Global Online Counter (Supabase Free Tier)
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

            {/* 4. Stripe Pro Fallback Payment Links */}
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '12px',
                background: 'rgba(250, 204, 21, 0.08)',
                border: '1px solid rgba(250, 204, 21, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fef08a' }}>
                💳 Stripe Payment Links Fallback ($1.99/mo &amp; $14.99/yr)
              </div>
              <div style={{ fontSize: '0.71rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                Set your Stripe Payment Link redirect URL to{' '}
                <code>?pro=success&amp;session_id=&#123;CHECKOUT_SESSION_ID&#125;</code> so
                purchases verify securely against <code>/api/stripe-webhook</code>!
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
  );
};

export default React.memo(AdminInboxModal);
