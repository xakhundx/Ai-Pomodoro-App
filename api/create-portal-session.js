/**
 * Vercel Serverless Function: Create a Stripe Billing Portal session
 * Allows Pro subscribers to cancel or update their payment method in 1 click.
 */
import {
  parseJsonBody,
  resolveServerOrigin,
  sanitizeReturnUrl,
} from './create-checkout-session.js';

const ACTIVE_STATUSES = new Set(['active', 'trialing', 'past_due']);

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) {
    return res.status(503).json({ error: 'STRIPE_SECRET_KEY not configured.' });
  }

  try {
    const body = parseJsonBody(req.body);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Valid email is required to open Billing Portal.' });
    }

    // Search up to 5 customers in case of duplicate guest checkouts, preferring one with an active subscription
    const customerSearch = await fetch(
      `https://api.stripe.com/v1/customers?email=${encodeURIComponent(email)}&limit=5`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    if (!customerSearch.ok) {
      return res.status(502).json({ error: 'Unable to look up billing account right now.' });
    }
    const customersData = await customerSearch.json();
    const customers = Array.isArray(customersData?.data) ? customersData.data : [];
    if (customers.length === 0) {
      return res.status(404).json({ error: 'No Stripe subscription found for this email.' });
    }

    let customerId = customers[0].id;
    if (customers.length > 1) {
      for (const candidate of customers) {
        const subRes = await fetch(
          `https://api.stripe.com/v1/subscriptions?customer=${encodeURIComponent(
            candidate.id
          )}&status=all&limit=5`,
          { headers: { Authorization: `Bearer ${secretKey}` } }
        );
        if (!subRes.ok) continue;
        const subData = await subRes.json();
        if ((subData?.data || []).some(s => ACTIVE_STATUSES.has(s.status))) {
          customerId = candidate.id;
          break;
        }
      }
    }

    const serverOrigin = resolveServerOrigin(req.headers);
    const safeReturnUrl = sanitizeReturnUrl(body.returnUrl, serverOrigin);
    const params = new URLSearchParams();
    params.append('customer', customerId);
    params.append('return_url', safeReturnUrl);

    const portalRes = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });
    const portalData = await portalRes.json();
    if (!portalRes.ok) {
      return res.status(portalRes.status).json({ error: portalData.error?.message || 'Portal error' });
    }

    return res.status(200).json({ url: portalData.url });
  } catch (err) {
    console.error('Stripe portal error:', err);
    return res.status(500).json({ error: 'Unable to open Stripe Billing Portal.' });
  }
}
