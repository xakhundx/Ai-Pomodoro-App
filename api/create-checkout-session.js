/**
 * Vercel Serverless Function: Create a verified Stripe Checkout Session ($1.99/mo or $14.99/yr)
 * Supports Cards, Apple Pay, Google Pay & Stripe Link automatically.
 *
 * Required Vercel Environment Variables:
 * - STRIPE_SECRET_KEY (sk_live_... or sk_test_...)
 * - STRIPE_PRICE_MONTHLY (price_... for $1.99/month recurring)
 * - STRIPE_PRICE_ANNUAL (price_... for $14.99/year recurring)
 * Optional:
 * - ALLOWED_RETURN_ORIGINS (comma-separated list of allowed origins, e.g. https://focusarena.app)
 */

const DEFAULT_FALLBACK_URL = 'https://xakhundx.github.io/Ai-Pomodoro-App';

export function parseJsonBody(body) {
  if (!body) return {};
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof body === 'object' ? body : {};
}

function normalizeHostName(rawHost) {
  if (!rawHost || typeof rawHost !== 'string') return null;
  const cleaned = rawHost.trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0];
  // Strip optional port for hostname comparison
  const hostOnly = cleaned.split(':')[0];
  if (!hostOnly || !/^[a-z0-9.-]+$/.test(hostOnly)) return null;
  return hostOnly;
}

/**
 * Resolves the server's own trusted origin from Vercel env vars or request Host header
 * (NEVER from attacker-controlled `Origin` / `Referer` headers).
 */
export function resolveServerOrigin(reqHeaders) {
  const hostHeader = reqHeaders?.['x-forwarded-host'] || reqHeaders?.host;
  const envHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const raw = typeof hostHeader === 'string' && hostHeader.trim() ? hostHeader.trim() : envHost;
  if (!raw || typeof raw !== 'string') return null;
  const cleanHost = raw.trim().replace(/^https?:\/\//, '').split('/')[0];
  if (!cleanHost || !/^[a-z0-9.-]+(?::\d+)?$/i.test(cleanHost)) return null;
  const proto =
    cleanHost.startsWith('localhost') || cleanHost.startsWith('127.0.0.1') ? 'http' : 'https';
  return `${proto}://${cleanHost}`;
}

/**
 * Strictly validates checkout / billing-portal return URLs against an explicit trust allowlist.
 * Blocks open redirects, `javascript:` URLs, attacker-controlled `Origin` headers, and arbitrary `*.vercel.app` hosts.
 */
export function sanitizeReturnUrl(rawUrl, serverOrigin) {
  const configuredOrigins = (process.env.ALLOWED_RETURN_ORIGINS || '')
    .split(',')
    .map(s => s.trim().toLowerCase().replace(/\/+$/, ''))
    .filter(Boolean);

  const trustedServerHosts = new Set(
    [
      normalizeHostName(serverOrigin),
      normalizeHostName(process.env.VERCEL_URL),
      normalizeHostName(process.env.VERCEL_PROJECT_PRODUCTION_URL),
    ].filter(Boolean)
  );

  const candidates = [rawUrl, serverOrigin, DEFAULT_FALLBACK_URL];

  for (const candidate of candidates) {
    if (!candidate || typeof candidate !== 'string') continue;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const host = parsed.hostname.toLowerCase();
      const originLower = parsed.origin.toLowerCase();

      const isLocal = host === 'localhost' || host === '127.0.0.1';
      const isGhPagesRepo =
        host === 'xakhundx.github.io' &&
        (parsed.pathname === '/Ai-Pomodoro-App' ||
          parsed.pathname.startsWith('/Ai-Pomodoro-App/'));
      const isOwnDeployment = trustedServerHosts.has(host);
      const isExplicitlyAllowed = configuredOrigins.includes(originLower);

      if (!isLocal && !isGhPagesRepo && !isOwnDeployment && !isExplicitlyAllowed) {
        continue;
      }

      // Keep origin + clean pathname (strip existing query/hash so return params never stack)
      const cleanPath = parsed.pathname.replace(/\/+$/, '');
      return `${parsed.origin}${cleanPath}`;
    } catch {
      continue;
    }
  }
  return DEFAULT_FALLBACK_URL;
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    return res.status(503).json({
      error: 'Stripe server checkout is not configured yet. Set STRIPE_SECRET_KEY in Vercel.',
    });
  }

  try {
    const body = parseJsonBody(req.body);
    const plan = body.plan === 'annual' ? 'annual' : 'monthly';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const visitorId = typeof body.visitorId === 'string' ? body.visitorId.trim().slice(0, 80) : '';
    const priceId =
      plan === 'annual' ? process.env.STRIPE_PRICE_ANNUAL : process.env.STRIPE_PRICE_MONTHLY;

    if (!priceId) {
      return res.status(503).json({
        error: `Missing Stripe price ID for ${plan} plan in Vercel environment variables.`,
      });
    }

    const serverOrigin = resolveServerOrigin(req.headers);
    const baseUrl = sanitizeReturnUrl(body.returnUrl, serverOrigin);
    const params = new URLSearchParams();
    params.append('mode', 'subscription');
    params.append('line_items[0][price]', priceId);
    params.append('line_items[0][quantity]', '1');
    params.append('success_url', `${baseUrl}/?pro=success&session_id={CHECKOUT_SESSION_ID}`);
    params.append('cancel_url', `${baseUrl}/?pro=cancelled`);
    params.append('allow_promotion_codes', 'true');
    params.append('metadata[plan]', plan);
    if (email && email.includes('@') && email.length <= 254) {
      params.append('customer_email', email);
    }
    if (visitorId) {
      params.append('client_reference_id', visitorId);
      params.append('metadata[visitorId]', visitorId);
    }

    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const data = await stripeRes.json();
    if (!stripeRes.ok) {
      return res.status(stripeRes.status).json({ error: data.error?.message || 'Stripe error' });
    }

    return res.status(200).json({ url: data.url, sessionId: data.id });
  } catch (err) {
    console.error('Stripe checkout creation failed:', err);
    return res.status(500).json({ error: 'Unable to initialize Stripe Checkout.' });
  }
}
