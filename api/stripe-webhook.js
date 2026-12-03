/**
 * Vercel Serverless Function:
 * 1) GET ?session_id=cs_...     -> Strictly verifies a completed/paid Stripe Checkout Session
 * 2) GET ?restore_email=...     -> Verifies an active/trialing Stripe subscription (or Supabase fallback when offline)
 * 3) POST (Stripe Webhook)      -> Verifies raw-body HMAC-SHA256 Stripe-Signature & syncs subscription status to Supabase
 */
import crypto from 'node:crypto';

export const config = {
  api: {
    bodyParser: false,
  },
};

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing']);

/**
 * Detects 'annual' vs 'monthly' from Stripe Checkout Session metadata, expanded line items, or amount.
 * Works for BOTH `/api/create-checkout-session` AND direct Stripe Payment Links!
 */
export function detectPlanFromSession(session) {
  if (!session || typeof session !== 'object') return 'monthly';
  if (session.metadata?.plan === 'annual') return 'annual';
  const interval = session.line_items?.data?.[0]?.price?.recurring?.interval;
  if (interval === 'year') return 'annual';
  if (interval === 'month') return 'monthly';
  if (typeof session.amount_total === 'number' && session.amount_total >= 1000) {
    return 'annual';
  }
  return 'monthly';
}

/**
 * Constant-time Stripe Webhook HMAC-SHA256 signature verification (zero external dependencies).
 */
export function verifyStripeWebhookSignature(
  rawBody,
  signatureHeader,
  webhookSecret,
  nowSeconds = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300
) {
  if (
    typeof rawBody !== 'string' ||
    typeof signatureHeader !== 'string' ||
    typeof webhookSecret !== 'string' ||
    !webhookSecret.trim()
  ) {
    return { valid: false, reason: 'Missing payload, signature header, or webhook secret.' };
  }

  let timestamp = null;
  const signatures = [];
  for (const part of signatureHeader.split(',')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key === 't' && /^\d+$/.test(val)) {
      timestamp = Number(val);
    } else if (key === 'v1' && /^[0-9a-fA-F]{64}$/.test(val)) {
      signatures.push(val.toLowerCase());
    }
  }

  if (!timestamp || signatures.length === 0) {
    return { valid: false, reason: 'Malformed Stripe-Signature header.' };
  }

  if (Math.abs(nowSeconds - timestamp) > toleranceSeconds) {
    return { valid: false, reason: 'Webhook timestamp outside replay tolerance window.' };
  }

  const expectedHex = crypto
    .createHmac('sha256', webhookSecret.trim())
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  for (const sigHex of signatures) {
    const candidateBuf = Buffer.from(sigHex, 'hex');
    if (
      candidateBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(candidateBuf, expectedBuf)
    ) {
      return { valid: true, timestamp };
    }
  }

  return { valid: false, reason: 'Stripe webhook signature mismatch.' };
}

/**
 * Reads the exact untouched raw UTF-8 request body BEFORE touching `req.body`,
 * because Vercel's `@vercel/node` runtime defines a lazy getter on `req.body` that JSON-parses
 * the stream and destroys exact byte formatting required for Stripe's HMAC-SHA256 verification.
 */
export async function readRawRequestBody(req) {
  if (typeof req.rawBody === 'string') return req.rawBody;
  if (Buffer.isBuffer(req.rawBody)) return req.rawBody.toString('utf8');

  // Check if `req.body` is already a concrete own data property (not a lazy getter!)
  const bodyDesc = Object.getOwnPropertyDescriptor(req, 'body');
  const hasConcreteBody = Boolean(bodyDesc && 'value' in bodyDesc && bodyDesc.value !== undefined);

  if (!hasConcreteBody && typeof req[Symbol.asyncIterator] === 'function' && !req.readableEnded) {
    const chunks = [];
    for await (const chunk of req) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  if (typeof req.body === 'string') return req.body;
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  return '';
}

/**
 * Upserts a verified Pro entitlement row into Supabase `pro_subscriptions`.
 * Intentionally omits undefined optional fields so partial webhook updates (e.g. `invoice.payment_failed`)
 * never clobber an existing annual `plan`, `visitor_id`, or `current_period_end`.
 */
async function upsertSupabaseProEntitlement(record) {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceRoleKey || !record?.email) return false;

  const payload = {
    email: record.email.trim().toLowerCase(),
    updated_at: new Date().toISOString(),
  };
  if (record.customerId !== undefined) payload.stripe_customer_id = record.customerId;
  if (record.subscriptionId !== undefined) payload.stripe_subscription_id = record.subscriptionId;
  if (record.visitorId !== undefined) payload.visitor_id = record.visitorId;
  if (record.plan !== undefined) payload.plan = record.plan;
  if (record.status !== undefined) payload.status = record.status;
  if (record.currentPeriodEnd !== undefined) payload.current_period_end = record.currentPeriodEnd;

  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/pro_subscriptions?on_conflict=email`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  } catch (err) {
    console.error('Supabase pro_subscriptions upsert failed:', err);
    return false;
  }
}

async function checkSupabaseProEntitlement(email) {
  const supabaseUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/$/, '');
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!supabaseUrl || !serviceRoleKey || !email) return null;

  try {
    const res = await fetch(
      `${supabaseUrl}/rest/v1/pro_subscriptions?select=email,status,plan&email=eq.${encodeURIComponent(
        email
      )}&limit=1`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row) return null;
    return {
      active: ACTIVE_SUBSCRIPTION_STATUSES.has(String(row.status || '').toLowerCase()),
      status: row.status,
      plan: row.plan || 'monthly',
    };
  } catch {
    return null;
  }
}

async function resolveEmailForCustomer(customerId, secretKey) {
  if (!customerId || !secretKey) return null;
  try {
    const res = await fetch(
      `https://api.stripe.com/v1/customers/${encodeURIComponent(customerId)}`,
      { headers: { Authorization: `Bearer ${secretKey}` } }
    );
    if (!res.ok) return null;
    const customer = await res.json();
    return typeof customer?.email === 'string' ? customer.email.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Stripe-Signature');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const secretKey = process.env.STRIPE_SECRET_KEY;

  // 1. Client-side post-checkout verification OR cross-device Pro restore by email
  if (req.method === 'GET') {
    const sessionId = req.query?.session_id;
    const restoreEmail = req.query?.restore_email;

    // 1A. Verify a Stripe Checkout Session ID
    if (sessionId !== undefined) {
      if (!secretKey) {
        return res.status(503).json({ verified: false, error: 'STRIPE_SECRET_KEY not configured.' });
      }
      if (typeof sessionId !== 'string' || !/^cs_(?:test_|live_)?[a-zA-Z0-9_]+$/.test(sessionId)) {
        return res.status(400).json({ verified: false, error: 'Invalid session_id format.' });
      }

      try {
        const stripeRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(
            sessionId
          )}?expand[]=line_items`,
          { headers: { Authorization: `Bearer ${secretKey}` } }
        );
        const session = await stripeRes.json();
        const paid =
          stripeRes.ok &&
          session.status === 'complete' &&
          (session.payment_status === 'paid' || session.payment_status === 'no_payment_required');

        const email =
          (session.customer_details?.email || session.customer_email || '').trim().toLowerCase() ||
          null;
        const plan = detectPlanFromSession(session);

        if (paid && email) {
          await upsertSupabaseProEntitlement({
            email,
            customerId: typeof session.customer === 'string' ? session.customer : undefined,
            subscriptionId:
              typeof session.subscription === 'string' ? session.subscription : undefined,
            visitorId: session.client_reference_id || undefined,
            plan,
            status: 'active',
          });
        }

        return res.status(200).json({
          verified: paid,
          email: paid ? email : null,
          visitorId: paid ? session.client_reference_id || null : null,
          plan: paid ? plan : null,
        });
      } catch (err) {
        console.error('Stripe session verification failed:', err);
        return res.status(500).json({ verified: false, error: 'Verification request failed.' });
      }
    }

    // 1B. Cross-device Pro Restore by Checkout Email
    if (restoreEmail !== undefined) {
      const cleanEmail =
        typeof restoreEmail === 'string' ? restoreEmail.trim().toLowerCase() : '';
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || cleanEmail.length > 254) {
        return res.status(400).json({ active: false, error: 'Please enter a valid email address.' });
      }

      if (!secretKey) {
        const cached = await checkSupabaseProEntitlement(cleanEmail);
        if (cached) {
          return res.status(200).json({
            active: cached.active,
            email: cached.active ? cleanEmail : null,
            plan: cached.active ? cached.plan : null,
          });
        }
        return res.status(503).json({ active: false, error: 'Stripe verification not configured.' });
      }

      try {
        // Check Stripe Customers matching this email (up to 5 in case of duplicate guest checkouts)
        const custRes = await fetch(
          `https://api.stripe.com/v1/customers?email=${encodeURIComponent(cleanEmail)}&limit=5`,
          { headers: { Authorization: `Bearer ${secretKey}` } }
        );

        if (!custRes.ok) {
          // Only fall back to Supabase cache if Stripe itself returned an upstream error
          const dbFallback = await checkSupabaseProEntitlement(cleanEmail);
          if (dbFallback) {
            return res.status(200).json({
              active: dbFallback.active,
              email: dbFallback.active ? cleanEmail : null,
              plan: dbFallback.active ? dbFallback.plan : null,
              status: dbFallback.status,
            });
          }
          return res.status(502).json({ active: false, error: 'Unable to reach billing provider.' });
        }

        const custData = await custRes.json();
        const customers = Array.isArray(custData?.data) ? custData.data : [];
        let sawInactiveSubscription = false;

        for (const customer of customers) {
          const subRes = await fetch(
            `https://api.stripe.com/v1/subscriptions?customer=${encodeURIComponent(
              customer.id
            )}&status=all&limit=5`,
            { headers: { Authorization: `Bearer ${secretKey}` } }
          );
          if (!subRes.ok) continue;
          const subData = await subRes.json();
          const subs = Array.isArray(subData?.data) ? subData.data : [];
          if (subs.length > 0) sawInactiveSubscription = true;
          const activeSub = subs.find(sub => ACTIVE_SUBSCRIPTION_STATUSES.has(sub.status));
          if (activeSub) {
            const interval = activeSub.items?.data?.[0]?.price?.recurring?.interval;
            const plan = interval === 'year' ? 'annual' : 'monthly';
            await upsertSupabaseProEntitlement({
              email: cleanEmail,
              customerId: customer.id,
              subscriptionId: activeSub.id,
              plan,
              status: activeSub.status,
              currentPeriodEnd: activeSub.current_period_end
                ? new Date(activeSub.current_period_end * 1000).toISOString()
                : undefined,
            });
            return res.status(200).json({
              active: true,
              email: cleanEmail,
              plan,
              status: activeSub.status,
            });
          }
        }

        // Stripe is live and authoritative: do NOT fall back to a stale Supabase `active` row!
        if (sawInactiveSubscription) {
          await upsertSupabaseProEntitlement({
            email: cleanEmail,
            status: 'canceled',
          });
        }

        return res.status(200).json({ active: false });
      } catch (err) {
        console.error('Stripe restore check failed:', err);
        const dbFallback = await checkSupabaseProEntitlement(cleanEmail);
        if (dbFallback) {
          return res.status(200).json({
            active: dbFallback.active,
            email: dbFallback.active ? cleanEmail : null,
            plan: dbFallback.active ? dbFallback.plan : null,
            status: dbFallback.status,
          });
        }
        return res.status(500).json({ active: false, error: 'Unable to check subscription right now.' });
      }
    }

    return res.status(400).json({ verified: false, error: 'Missing session_id or restore_email.' });
  }

  // 2. Signed Stripe Webhook Event Receiver
  if (req.method === 'POST') {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return res.status(503).json({
        received: false,
        error: 'STRIPE_WEBHOOK_SECRET is not configured on the server.',
      });
    }

    const rawBody = await readRawRequestBody(req);
    const sigHeader = req.headers?.['stripe-signature'] || req.headers?.['Stripe-Signature'] || '';
    const check = verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret);
    if (!check.valid) {
      return res.status(400).json({ received: false, error: check.reason });
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return res.status(400).json({ received: false, error: 'Invalid JSON webhook payload.' });
    }

    const obj = event?.data?.object || {};
    let synced = false;

    if (event.type === 'checkout.session.completed') {
      const email = (obj.customer_details?.email || obj.customer_email || '').trim().toLowerCase();
      if (email && (obj.payment_status === 'paid' || obj.payment_status === 'no_payment_required')) {
        synced = await upsertSupabaseProEntitlement({
          email,
          customerId: typeof obj.customer === 'string' ? obj.customer : undefined,
          subscriptionId: typeof obj.subscription === 'string' ? obj.subscription : undefined,
          visitorId: obj.client_reference_id || undefined,
          plan: detectPlanFromSession(obj),
          status: 'active',
        });
      }
    } else if (
      event.type === 'customer.subscription.created' ||
      event.type === 'customer.subscription.updated' ||
      event.type === 'customer.subscription.deleted'
    ) {
      const customerId = typeof obj.customer === 'string' ? obj.customer : undefined;
      const email =
        (obj.metadata?.email || '').trim().toLowerCase() ||
        (await resolveEmailForCustomer(customerId, secretKey));
      if (email) {
        const status =
          event.type === 'customer.subscription.deleted' ? 'canceled' : obj.status || 'inactive';
        const interval = obj.items?.data?.[0]?.price?.recurring?.interval;
        const plan = interval === 'year' ? 'annual' : interval === 'month' ? 'monthly' : undefined;
        synced = await upsertSupabaseProEntitlement({
          email,
          customerId,
          subscriptionId: obj.id || undefined,
          plan,
          status,
          currentPeriodEnd: obj.current_period_end
            ? new Date(obj.current_period_end * 1000).toISOString()
            : undefined,
        });
      }
    } else if (event.type === 'invoice.payment_failed') {
      const email =
        (obj.customer_email || '').trim().toLowerCase() ||
        (await resolveEmailForCustomer(
          typeof obj.customer === 'string' ? obj.customer : null,
          secretKey
        ));
      if (email) {
        synced = await upsertSupabaseProEntitlement({
          email,
          customerId: typeof obj.customer === 'string' ? obj.customer : undefined,
          subscriptionId: typeof obj.subscription === 'string' ? obj.subscription : undefined,
          status: 'past_due',
        });
      }
    }

    return res.status(200).json({ received: true, type: event.type, synced });
  }

  return res.status(405).json({ error: 'Method Not Allowed' });
}
