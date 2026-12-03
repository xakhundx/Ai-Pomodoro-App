/// <reference types="vite/client" />
import { APP_CONFIG } from '../config/appConfig';

export interface VerifyCheckoutResult {
  status: 'verified' | 'unverified' | 'unavailable';
  email?: string | null;
  plan?: 'monthly' | 'annual';
  message?: string;
}

export interface RestoreProResult {
  status: 'active' | 'not_found' | 'unavailable' | 'invalid';
  email?: string;
  plan?: 'monthly' | 'annual';
  message: string;
}

function normalizeOrigin(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the serverless backend origin for Stripe & AI API calls.
 * - Returns `''` (same-origin relative `/api/*`) on Vercel, custom domains, or localhost.
 * - On static GitHub Pages (`*.github.io`), uses `VITE_API_BASE_URL`, `localStorage('pomodoro-api-base-url')`,
 *   `APP_CONFIG.API_BASE_URL`, or the origin of a configured `pomodoro-coach-api-url`.
 * - Returns `null` on static GitHub Pages when no backend origin is configured.
 */
export function resolveBackendOrigin(hostnameOverride?: string): string | null {
  let configured = '';
  try {
    configured =
      ((import.meta as any).env?.VITE_API_BASE_URL as string) ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('pomodoro-api-base-url')) ||
      APP_CONFIG.API_BASE_URL ||
      (typeof localStorage !== 'undefined' && localStorage.getItem('pomodoro-coach-api-url')) ||
      APP_CONFIG.COACH_API_URL ||
      '';
  } catch {
    configured = APP_CONFIG.API_BASE_URL || APP_CONFIG.COACH_API_URL || '';
  }

  const normalized = normalizeOrigin(configured);
  if (normalized) return normalized;

  const host = (
    hostnameOverride ??
    (typeof window !== 'undefined' ? window.location.hostname : '')
  ).toLowerCase();

  if (host.endsWith('.github.io')) return null;
  return '';
}

export function resolvePaymentEndpoint(
  path: '/api/create-checkout-session' | '/api/create-portal-session' | '/api/stripe-webhook',
  hostnameOverride?: string
): string | null {
  const origin = resolveBackendOrigin(hostnameOverride);
  if (origin === null) return null;
  return `${origin}${path}`;
}

/**
 * Appends optional Stripe Payment Link prefill parameters cleanly without breaking existing query params.
 */
export function buildStripePaymentLinkUrl(
  rawLink: string,
  opts?: { email?: string; visitorId?: string }
): string | null {
  const trimmed = (rawLink || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (opts?.email && opts.email.includes('@') && !parsed.searchParams.has('prefilled_email')) {
      parsed.searchParams.set('prefilled_email', opts.email.trim().toLowerCase());
    }
    if (opts?.visitorId && !parsed.searchParams.has('client_reference_id')) {
      parsed.searchParams.set('client_reference_id', opts.visitorId);
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Strictly verifies a Stripe Checkout return (`?pro=success&session_id=cs_...`).
 * NEVER unlocks Pro if the server explicitly returns `verified: false` or if `session_id` is missing/invalid.
 */
export async function verifyStripeCheckoutSession(
  sessionId: string | null,
  hostnameOverride?: string
): Promise<VerifyCheckoutResult> {
  const cleanId = (sessionId || '').trim();
  if (!cleanId || !/^cs_(?:test_|live_)?[a-zA-Z0-9_]+$/.test(cleanId)) {
    return {
      status: 'unverified',
      message:
        'Missing payment receipt code. If you just subscribed, open Pro and tap "Restore Pro" with your checkout email.',
    };
  }

  const endpoint = resolvePaymentEndpoint('/api/stripe-webhook', hostnameOverride);
  if (!endpoint) {
    return {
      status: 'unavailable',
      message:
        'Payment verification server is offline right now. Tap "Restore Pro" once connected or contact support.',
    };
  }

  try {
    const res = await fetch(`${endpoint}?session_id=${encodeURIComponent(cleanId)}`);
    if (res.status === 404 || res.status === 503) {
      return {
        status: 'unavailable',
        message: 'Checkout verification service is temporarily unavailable. Please retry in a moment.',
      };
    }
    const data = await res.json().catch(() => null);
    if (res.ok && data?.verified === true) {
      return {
        status: 'verified',
        email: data.email || null,
        plan: data.plan === 'annual' ? 'annual' : 'monthly',
      };
    }
    return {
      status: 'unverified',
      message:
        'We could not verify a completed payment for this link. If you completed checkout, use "Restore Pro" with your receipt email.',
    };
  } catch {
    return {
      status: 'unavailable',
      message: 'Network error while verifying checkout. Please check your connection and try "Restore Pro".',
    };
  }
}

/**
 * Restores an active Pro subscription on any new phone/laptop by checking the checkout email
 * against Stripe Subscriptions (and Supabase `pro_subscriptions`).
 */
export async function restoreProSubscriptionByEmail(
  rawEmail: string,
  hostnameOverride?: string
): Promise<RestoreProResult> {
  const email = (rawEmail || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      status: 'invalid',
      message: 'Please enter the email address from your Stripe receipt.',
    };
  }

  const endpoint = resolvePaymentEndpoint('/api/stripe-webhook', hostnameOverride);
  if (!endpoint) {
    return {
      status: 'unavailable',
      message:
        'Automatic subscription restore is coming online soon. Need help right away? Email our team and we will activate your device!',
    };
  }

  try {
    const res = await fetch(`${endpoint}?restore_email=${encodeURIComponent(email)}`);
    if (res.status === 404 || res.status === 503) {
      return {
        status: 'unavailable',
        message:
          'Subscription verification is temporarily offline. Please try again shortly or reach out to support.',
      };
    }
    const data = await res.json().catch(() => null);
    if (res.ok && data?.active === true) {
      return {
        status: 'active',
        email: data.email || email,
        plan: data.plan === 'annual' ? 'annual' : 'monthly',
        message: 'Pro subscription verified! All worlds are now unlocked on this device.',
      };
    }
    return {
      status: 'not_found',
      message:
        'No active Pro subscription was found for that email yet. Double-check the email on your Stripe receipt.',
    };
  } catch {
    return {
      status: 'unavailable',
      message: 'Could not reach the verification service right now. Please try again in a moment.',
    };
  }
}
