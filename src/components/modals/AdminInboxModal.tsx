import React, { useState } from 'react';
import { APP_CONFIG } from '../../config/appConfig';
import type { FeedbackDeliveryResult } from '../../services/feedback';
import { resetCoachEndpointCache } from '../../services/gemini';
import { resolveBackendOrigin } from '../../services/payments';
import { getSpotifyRedirectUri } from '../../services/spotifyAuth';
import type { AdminNotification } from '../../types/app';

interface AdminInboxModalProps {
  open: boolean;
  isOwner: boolean;
  onClose: () => void;
  adminNotifications: AdminNotification[];
  cloudInboxStatus: 'connected_api' | 'connected_supabase' | 'local_only';
  isSyncingInbox: boolean;
  lastInboxSyncError: string | null;
  formSubmitNeedsActivation: boolean;
  onRefreshInbox: () => void;
  onSendTestFeedback: () => Promise<FeedbackDeliveryResult>;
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
  web3FormsKey: string;
  setWeb3FormsKey: (val: string) => void;
  adminInboxSecret: string;
  setAdminInboxSecret: (val: string) => void;
}

const AdminInboxModal: React.FC<AdminInboxModalProps> = ({
  open,
  isOwner,
  onClose,
  adminNotifications,
  cloudInboxStatus,
  isSyncingInbox,
  lastInboxSyncError,
  formSubmitNeedsActivation,
  onRefreshInbox,
  onSendTestFeedback,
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
  web3FormsKey,
  setWeb3FormsKey,
  adminInboxSecret,
  setAdminInboxSecret,
}) => {
  const [adminInboxTab, setAdminInboxTab] = useState<'inbox' | 'setup'>('inbox');
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);
  const [testingDelivery, setTestingDelivery] = useState(false);
  const [lastTestResult, setLastTestResult] = useState<FeedbackDeliveryResult | null>(null);

  if (!isOwner || !open) return null;

  const backendActive = resolveBackendOrigin() !== null;
  const hasStripeLinks = Boolean(stripeCheckoutUrl.trim() || stripeAnnualUrl.trim());
  const hasSupabase = Boolean(supabaseUrlInput.trim() && supabaseAnonInput.trim());
  const hasSpotify = Boolean(spotifyClientId.trim());
  const hasCloudInbox = cloudInboxStatus !== 'local_only';

  const handleRunTest = async () => {
    setTestingDelivery(true);
    try {
      const res = await onSendTestFeedback();
      setLastTestResult(res);
    } finally {
      setTestingDelivery(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="Owner Admin Panel"
        style={{ maxWidth: '660px' }}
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: hasCloudInbox
                      ? 'rgba(34, 197, 94, 0.16)'
                      : 'rgba(250, 204, 21, 0.15)',
                    border: hasCloudInbox
                      ? '1px solid rgba(74, 222, 128, 0.4)'
                      : '1px solid rgba(250, 204, 21, 0.4)',
                    color: hasCloudInbox ? '#86efac' : '#fde047',
                  }}
                >
                  {cloudInboxStatus === 'connected_api'
                    ? '☁️ Cross-Device Inbox Live (/api/feedback)'
                    : cloudInboxStatus === 'connected_supabase'
                    ? '☁️ Cross-Device Inbox Live (Supabase)'
                    : '⚠️ Local Browser Only (No Cloud Inbox)'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="outline"
                  disabled={isSyncingInbox}
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.73rem' }}
                  onClick={onRefreshInbox}
                >
                  {isSyncingInbox ? '↻ Syncing...' : '↻ Refresh'}
                </button>
                <button
                  type="button"
                  className="outline"
                  disabled={testingDelivery}
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.73rem' }}
                  onClick={() => void handleRunTest()}
                >
                  {testingDelivery ? 'Testing...' : '🧪 Test Delivery'}
                </button>
                <button
                  type="button"
                  className="outline"
                  style={{ padding: '0.35rem 0.65rem', fontSize: '0.73rem' }}
                  onClick={onExportUsersCsv}
                >
                  📥 Export CSV
                </button>
              </div>
            </div>

            {/* Live Delivery Diagnostic Card (shown after Test Delivery or when FormSubmit needs activation) */}
            {(lastTestResult || formSubmitNeedsActivation) && (
              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '12px',
                  background:
                    lastTestResult?.delivered && !lastTestResult.needsEmailActivation
                      ? 'rgba(34, 197, 94, 0.1)'
                      : 'rgba(249, 115, 22, 0.12)',
                  border:
                    lastTestResult?.delivered && !lastTestResult.needsEmailActivation
                      ? '1px solid rgba(74, 222, 128, 0.35)'
                      : '1px solid rgba(251, 146, 60, 0.45)',
                  fontSize: '0.74rem',
                  color: '#f1f5f9',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                }}
              >
                {lastTestResult && (
                  <>
                    <div style={{ fontWeight: 800 }}>
                      {lastTestResult.delivered
                        ? '✅ Delivery Test Completed'
                        : '⚠️ Delivery Test Could Not Reach Remote Inbox'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', color: '#cbd5e1' }}>
                      <span>
                        {lastTestResult.channels.emailRelay ? '✅' : '❌'} Email Relay (
                        {lastTestResult.emailProvider || 'none'})
                      </span>
                      <span>
                        {lastTestResult.channels.cloudInbox ? '✅' : '⚠️'} Cloud Inbox (Supabase)
                      </span>
                      <span>{lastTestResult.channels.apiRelay ? '✅' : '⚠️'} Backend API</span>
                    </div>
                    {lastTestResult.detailMessage && (
                      <div style={{ color: '#fde047', fontSize: '0.72rem' }}>
                        Relay response: {lastTestResult.detailMessage}
                      </div>
                    )}
                  </>
                )}
                {(formSubmitNeedsActivation || lastTestResult?.needsEmailActivation) && (
                  <div style={{ color: '#fed7aa', lineHeight: 1.45 }}>
                    <strong>📧 One-Time Gmail Activation Required:</strong> FormSubmit requires
                    you to open <strong>{APP_CONFIG.OWNER_EMAIL}</strong> (check Spam/Promotions
                    too) and click <strong>&ldquo;Activate Form&rdquo;</strong> once for this
                    domain. Until clicked, Guest emails sent via FormSubmit are held!
                  </div>
                )}
              </div>
            )}

            {/* Clear Explanation when Cross-Device Cloud Inbox is not yet configured */}
            {!hasCloudInbox && (
              <div
                style={{
                  padding: '0.75rem 0.9rem',
                  borderRadius: '12px',
                  background: 'rgba(250, 204, 21, 0.08)',
                  border: '1px solid rgba(250, 204, 21, 0.3)',
                  fontSize: '0.73rem',
                  color: '#e2e8f0',
                  lineHeight: 1.45,
                }}
              >
                <div style={{ fontWeight: 800, color: '#fde047', marginBottom: '3px' }}>
                  Why Guest feedback from other devices isn&apos;t syncing into this in-app inbox
                  yet:
                </div>
                This static site has no shared database configured yet, so this in-app list only
                shows items submitted on <em>this</em> browser while remote feedback forwards to{' '}
                <strong>{APP_CONFIG.OWNER_EMAIL}</strong>. To receive ALL Guest feedback from every
                device directly inside this Admin Inbox, add your free{' '}
                <code>SUPABASE_URL</code> + <code>SUPABASE_ANON_KEY</code> (after running{' '}
                <code>supabase_schema.sql</code>) in <code>src/config/appConfig.ts</code> and
                redeploy!
              </div>
            )}

            {lastInboxSyncError && (
              <div
                style={{
                  padding: '0.6rem 0.8rem',
                  borderRadius: '10px',
                  background: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(248, 113, 113, 0.35)',
                  fontSize: '0.73rem',
                  color: '#fecaca',
                }}
              >
                ⚠️ {lastInboxSyncError}
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                maxHeight: '320px',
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
                  No notifications yet. Click <strong>🧪 Test Delivery</strong> above or submit
                  feedback to verify both Gmail forwarding and Cloud Inbox sync.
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
                        gap: '8px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span style={{ fontWeight: 800, fontSize: '0.86rem' }}>
                        {item.type === 'new_user'
                          ? `🚀 New User: ${item.nickname}`
                          : item.type === 'survey'
                          ? `📋 Survey (${item.rating ?? 5}⭐): ${item.nickname}`
                          : `⭐ Instant Feedback (${item.rating ?? 5}⭐): ${item.nickname}`}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '1px 7px',
                            borderRadius: '999px',
                            background: item.syncedFromCloud
                              ? 'rgba(56, 189, 248, 0.18)'
                              : item.deliveryStatus === 'needs_activation'
                              ? 'rgba(249, 115, 22, 0.22)'
                              : 'rgba(255,255,255,0.1)',
                            color: item.syncedFromCloud
                              ? '#7dd3fc'
                              : item.deliveryStatus === 'needs_activation'
                              ? '#fdba74'
                              : '#cbd5e1',
                          }}
                        >
                          {item.syncedFromCloud
                            ? '☁️ Cloud'
                            : item.deliveryStatus === 'needs_activation'
                            ? '📧 Activate Gmail'
                            : item.deliveryStatus === 'local_only'
                            ? '💻 Local Only'
                            : '✉️ Sent'}
                        </span>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          {item.createdAt}
                        </span>
                      </div>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--accent)' }}>
                      {item.isGuest ? '👤 Guest' : '✉️ User'} • {item.gmail}
                      {item.favoriteTheme ? ` • Fav Theme: ${item.favoriteTheme}` : ''}
                      {item.activeTheme ? ` • World: ${item.activeTheme}` : ''}
                      {item.sourceHost ? ` • ${item.sourceHost}` : ''}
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
                <span>{hasCloudInbox ? '✅' : '⚠️'} Cross-Device Feedback Inbox</span>
                <span>{backendActive ? '✅' : '⚠️'} Vercel API Backend</span>
                <span>{backendActive || hasStripeLinks ? '✅' : '⚠️'} Stripe Pro Checkout</span>
                <span>{hasSupabase ? '✅' : '⚠️'} Supabase Cloud Sync</span>
                <span>{hasSpotify ? '✅' : '⚠️'} Spotify 1-Click Login</span>
              </div>
              <div style={{ color: '#cbd5e1', fontSize: '0.71rem', lineHeight: 1.4 }}>
                <strong>Important:</strong> Values pasted below save to <em>this browser only</em>{' '}
                (great for testing). For Guests on other devices to use Supabase, Web3Forms, or
                Vercel automatically, put the public keys in <code>src/config/appConfig.ts</code>{' '}
                (or <code>VITE_*</code> env vars) and redeploy!
              </div>
            </div>

            {/* 1. Unified Vercel Backend Origin (Powers AI Coach + Verified Stripe Payments + /api/feedback!) */}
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
                🌐 Vercel Backend URL (AI Coach + Stripe + Cross-Device /api/feedback)
              </div>
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                When deployed directly on Vercel, leave blank (same-origin <code>/api/*</code> is
                used automatically). If serving frontend on GitHub Pages, paste your Vercel app
                origin below (or set <code>APP_CONFIG.API_BASE_URL</code>).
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
              <input
                type="password"
                className="input-field"
                placeholder="Optional ADMIN_INBOX_SECRET (only if configured on Vercel)"
                value={adminInboxSecret}
                onChange={e => {
                  setAdminInboxSecret(e.target.value);
                  localStorage.setItem('pomodoro-admin-inbox-secret', e.target.value);
                }}
                style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
              />
            </div>

            {/* 2. Static-Site Email Relay (Web3Forms / FormSubmit) */}
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '12px',
                background: 'rgba(249, 115, 22, 0.08)',
                border: '1px solid rgba(251, 146, 60, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                gap: '7px',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 800, color: '#fed7aa' }}>
                📧 Direct Gmail Relay (Works on Static GitHub Pages)
              </div>
              <div style={{ fontSize: '0.72rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                By default, feedback forwards via <strong>FormSubmit</strong> to{' '}
                <code>{APP_CONFIG.OWNER_EMAIL}</code> (requires clicking the one-time{' '}
                <em>Activate Form</em> email on first send). For zero-activation-nag delivery across
                all devices &amp; domains, paste a free <strong>Web3Forms</strong> public access key
                (<code>web3forms.com</code>) below and in <code>APP_CONFIG.WEB3FORMS_ACCESS_KEY</code>:
              </div>
              <input
                type="text"
                className="input-field"
                placeholder="Optional Web3Forms Public Access Key (e.g. xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx)"
                value={web3FormsKey}
                onChange={e => {
                  setWeb3FormsKey(e.target.value);
                  localStorage.setItem('pomodoro-web3forms-key', e.target.value);
                }}
                style={{ padding: '0.5rem 0.7rem', fontSize: '0.78rem' }}
              />
            </div>

            {/* 3. Supabase Cloud Sync, Live Online Counter & Cross-Device Feedback Inbox */}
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
                ☁️ Cloud Sync, Live Users &amp; Cross-Device Feedback Inbox (Supabase Free Tier)
              </div>
              <div style={{ fontSize: '0.71rem', color: '#cbd5e1', lineHeight: 1.4 }}>
                Run <code>supabase_schema.sql</code> in Supabase SQL Editor to create{' '}
                <code>focus_feedback</code>, <code>focus_profiles</code>, and{' '}
                <code>focus_presence</code>. Paste URL &amp; Anon Key in{' '}
                <code>src/config/appConfig.ts</code> so every Guest device syncs here!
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

            {/* 4. Spotify 1-Click Login Integration */}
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

            {/* 5. Stripe Pro Fallback Payment Links */}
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
