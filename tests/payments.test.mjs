import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import webhookHandler, {
  detectPlanFromSession,
  readRawRequestBody,
  verifyStripeWebhookSignature,
} from '../api/stripe-webhook.js';
import checkoutHandler, { sanitizeReturnUrl } from '../api/create-checkout-session.js';
import portalHandler from '../api/create-portal-session.js';
import {
  buildStripePaymentLinkUrl,
  resolveBackendOrigin,
  resolvePaymentEndpoint,
  restoreProSubscriptionByEmail,
  verifyStripeCheckoutSession,
} from '../src/services/payments.ts';

function createMockRes() {
  const headers = {};
  return {
    statusCode: 200,
    headers,
    body: undefined,
    setHeader(k, v) {
      headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    end() {
      return this;
    },
  };
}

function signStripePayload(rawBody, secret, timestamp = Math.floor(Date.now() / 1000)) {
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`, 'utf8')
    .digest('hex');
  return `t=${timestamp},v1=${sig}`;
}

test('verifyStripeWebhookSignature: validates genuine HMAC-SHA256 signatures and rejects tampering/replays', () => {
  const secret = 'whsec_test_focus_arena_secret_123';
  const payload = JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' });
  const now = 1765000000;

  const validHeader = signStripePayload(payload, secret, now);
  assert.equal(verifyStripeWebhookSignature(payload, validHeader, secret, now).valid, true);

  // Supports rotated multi-v1 headers
  const rotatedHeader = `t=${now},v1=${'a'.repeat(64)},v1=${validHeader.split('v1=')[1]}`;
  assert.equal(verifyStripeWebhookSignature(payload, rotatedHeader, secret, now).valid, true);

  // Rejects tampered payload
  assert.equal(
    verifyStripeWebhookSignature(payload + ' ', validHeader, secret, now).valid,
    false
  );

  // Rejects wrong secret
  assert.equal(
    verifyStripeWebhookSignature(payload, validHeader, 'whsec_wrong', now).valid,
    false
  );

  // Rejects stale replay (> 300s old)
  const oldHeader = signStripePayload(payload, secret, now - 600);
  assert.equal(verifyStripeWebhookSignature(payload, oldHeader, secret, now).valid, false);

  // Rejects missing / malformed header
  assert.equal(verifyStripeWebhookSignature(payload, '', secret, now).valid, false);
  assert.equal(verifyStripeWebhookSignature(payload, 't=abc,v1=short', secret, now).valid, false);
});

test('api/stripe-webhook: strictly verifies paid checkout sessions and blocks unpaid/malformed sessions', async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevFetch = globalThis.fetch;
  process.env.STRIPE_SECRET_KEY = 'sk_test_123';

  try {
    // Reject invalid session_id format
    const resBad = createMockRes();
    await webhookHandler({ method: 'GET', query: { session_id: 'fake_id' } }, resBad);
    assert.equal(resBad.statusCode, 400);
    assert.equal(resBad.body.verified, false);

    // Paid completed session -> verified: true
    globalThis.fetch = async () => ({
      ok: true,
      async json() {
        return {
          status: 'complete',
          payment_status: 'paid',
          customer_details: { email: 'buyer@example.com' },
          client_reference_id: 'vis_1',
          metadata: { plan: 'annual' },
        };
      },
    });
    const resPaid = createMockRes();
    await webhookHandler({ method: 'GET', query: { session_id: 'cs_test_paid123' } }, resPaid);
    assert.equal(resPaid.statusCode, 200);
    assert.equal(resPaid.body.verified, true);
    assert.equal(resPaid.body.email, 'buyer@example.com');
    assert.equal(resPaid.body.plan, 'annual');

    // Unpaid open session -> verified: false
    globalThis.fetch = async () => ({
      ok: true,
      async json() {
        return {
          status: 'open',
          payment_status: 'unpaid',
          customer_details: { email: 'unpaid@example.com' },
        };
      },
    });
    const resUnpaid = createMockRes();
    await webhookHandler({ method: 'GET', query: { session_id: 'cs_test_open456' } }, resUnpaid);
    assert.equal(resUnpaid.statusCode, 200);
    assert.equal(resUnpaid.body.verified, false);
    assert.equal(resUnpaid.body.email, null);
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    globalThis.fetch = prevFetch;
  }
});

test('api/stripe-webhook: restores active subscriptions by email and rejects canceled/non-existent users', async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevFetch = globalThis.fetch;
  process.env.STRIPE_SECRET_KEY = 'sk_test_123';

  try {
    globalThis.fetch = async url => {
      if (String(url).includes('/v1/customers')) {
        return { ok: true, async json() { return { data: [{ id: 'cus_active_1' }] }; } };
      }
      return {
        ok: true,
        async json() {
          return {
            data: [
              {
                id: 'sub_123',
                status: 'active',
                items: { data: [{ price: { recurring: { interval: 'year' } } }] },
              },
            ],
          };
        },
      };
    };

    const resActive = createMockRes();
    await webhookHandler({ method: 'GET', query: { restore_email: 'PRO@Example.com' } }, resActive);
    assert.equal(resActive.statusCode, 200);
    assert.equal(resActive.body.active, true);
    assert.equal(resActive.body.email, 'pro@example.com');
    assert.equal(resActive.body.plan, 'annual');

    // Canceled subscription must return active: false
    globalThis.fetch = async url => {
      if (String(url).includes('/v1/customers')) {
        return { ok: true, async json() { return { data: [{ id: 'cus_old' }] }; } };
      }
      return { ok: true, async json() { return { data: [{ id: 'sub_old', status: 'canceled' }] }; } };
    };
    const resCanceled = createMockRes();
    await webhookHandler({ method: 'GET', query: { restore_email: 'old@example.com' } }, resCanceled);
    assert.equal(resCanceled.statusCode, 200);
    assert.equal(resCanceled.body.active, false);
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    globalThis.fetch = prevFetch;
  }
});

test('api/stripe-webhook POST: enforces Stripe-Signature verification', async () => {
  const prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_post_999';
  const rawBody = JSON.stringify({
    id: 'evt_checkout_1',
    type: 'checkout.session.completed',
    data: { object: { payment_status: 'paid', customer_email: 'fan@example.com' } },
  });

  try {
    // Reject bad signature
    const resBad = createMockRes();
    await webhookHandler(
      { method: 'POST', rawBody, headers: { 'stripe-signature': 't=123,v1=deadbeef' } },
      resBad
    );
    assert.equal(resBad.statusCode, 400);
    assert.equal(resBad.body.received, false);

    // Accept valid signed webhook
    const validSig = signStripePayload(rawBody, process.env.STRIPE_WEBHOOK_SECRET);
    const resOk = createMockRes();
    await webhookHandler(
      { method: 'POST', rawBody, headers: { 'stripe-signature': validSig } },
      resOk
    );
    assert.equal(resOk.statusCode, 200);
    assert.equal(resOk.body.received, true);
    assert.equal(resOk.body.type, 'checkout.session.completed');
  } finally {
    if (prevWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
  }
});

test('api/create-checkout-session: blocks open redirects via Origin spoofing and arbitrary *.vercel.app hosts', async () => {
  assert.equal(
    sanitizeReturnUrl('https://xakhundx.github.io/Ai-Pomodoro-App/?pro=old#hash'),
    'https://xakhundx.github.io/Ai-Pomodoro-App'
  );
  // Rejects unrelated subpath on xakhundx.github.io
  assert.equal(
    sanitizeReturnUrl('https://xakhundx.github.io/other-repo'),
    'https://xakhundx.github.io/Ai-Pomodoro-App'
  );
  // Accepts server's own deployment host when provided via serverOrigin
  assert.equal(
    sanitizeReturnUrl('https://my-focus-arena.vercel.app/', 'https://my-focus-arena.vercel.app'),
    'https://my-focus-arena.vercel.app'
  );
  // Rejects arbitrary attacker-owned *.vercel.app domain!
  assert.equal(
    sanitizeReturnUrl('https://attacker-phish.vercel.app/steal', 'https://my-focus-arena.vercel.app'),
    'https://my-focus-arena.vercel.app'
  );
  assert.equal(
    sanitizeReturnUrl('https://evil-phishing.example.com/steal'),
    'https://xakhundx.github.io/Ai-Pomodoro-App'
  );
  assert.equal(
    sanitizeReturnUrl('javascript:alert(1)'),
    'https://xakhundx.github.io/Ai-Pomodoro-App'
  );

  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevPrice = process.env.STRIPE_PRICE_MONTHLY;
  const prevFetch = globalThis.fetch;
  process.env.STRIPE_SECRET_KEY = 'sk_test_123';
  process.env.STRIPE_PRICE_MONTHLY = 'price_monthly_199';

  let sentBody = '';
  globalThis.fetch = async (_url, init) => {
    sentBody = init.body;
    return {
      ok: true,
      status: 200,
      async json() {
        return { id: 'cs_test_999', url: 'https://checkout.stripe.com/c/pay/cs_test_999' };
      },
    };
  };

  try {
    // Attacker spoofs BOTH Origin header AND body.returnUrl to evil.com; server Host is my-focus-arena.vercel.app
    const res = createMockRes();
    await checkoutHandler(
      {
        method: 'POST',
        headers: {
          origin: 'https://evil.com',
          host: 'my-focus-arena.vercel.app',
        },
        body: JSON.stringify({
          plan: 'monthly',
          email: 'user@example.com',
          visitorId: 'vis_42',
          returnUrl: 'https://evil.com/phish',
        }),
      },
      res
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.sessionId, 'cs_test_999');
    // Must ignore attacker Origin header and fall back to server's own Host!
    assert.match(sentBody, /my-focus-arena\.vercel\.app/);
    assert.doesNotMatch(sentBody, /evil\.com/);
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevPrice === undefined) delete process.env.STRIPE_PRICE_MONTHLY;
    else process.env.STRIPE_PRICE_MONTHLY = prevPrice;
    globalThis.fetch = prevFetch;
  }
});

test('api/stripe-webhook: preserves exact pretty-printed raw stream bytes without triggering Vercel lazy req.body getter', async () => {
  const prevWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const prevSupaUrl = process.env.SUPABASE_URL;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = globalThis.fetch;
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_stream_test_999';
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service_role_secret';

  // Pretty-printed JSON with indentation & newlines — identical to real Stripe webhook payloads!
  const prettyRawBody = JSON.stringify(
    {
      id: 'evt_fail_1',
      type: 'invoice.payment_failed',
      data: {
        object: {
          customer: 'cus_annual_1',
          subscription: 'sub_annual_1',
          customer_email: 'annual@example.com',
        },
      },
    },
    null,
    2
  );

  // Simulate Vercel @vercel/node IncomingMessage: readable stream + lazy getter on req.body that parses JSON
  const streamReq = Readable.from([Buffer.from(prettyRawBody, 'utf8')]);
  streamReq.method = 'POST';
  streamReq.headers = {
    'stripe-signature': signStripePayload(prettyRawBody, process.env.STRIPE_WEBHOOK_SECRET),
  };
  let lazyGetterInvoked = false;
  Object.defineProperty(streamReq, 'body', {
    configurable: true,
    get() {
      lazyGetterInvoked = true;
      return JSON.parse(prettyRawBody);
    },
  });

  let capturedUpsertBody = null;
  globalThis.fetch = async (_url, init) => {
    capturedUpsertBody = JSON.parse(init.body);
    return { ok: true, async json() { return []; } };
  };

  try {
    const res = createMockRes();
    await webhookHandler(streamReq, res);
    assert.equal(lazyGetterInvoked, false, 'Must read raw stream BEFORE triggering lazy req.body getter');
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.received, true);
    assert.equal(res.body.synced, true);
    // Partial invoice.payment_failed update MUST NOT clobber existing annual plan or visitor_id!
    assert.equal(capturedUpsertBody.status, 'past_due');
    assert.equal('plan' in capturedUpsertBody, false);
    assert.equal('visitor_id' in capturedUpsertBody, false);
  } finally {
    if (prevWebhookSecret === undefined) delete process.env.STRIPE_WEBHOOK_SECRET;
    else process.env.STRIPE_WEBHOOK_SECRET = prevWebhookSecret;
    if (prevSupaUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevSupaUrl;
    if (prevSupaKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
    globalThis.fetch = prevFetch;
  }

  // Also test detectPlanFromSession for direct Stripe Payment Links (no metadata.plan)
  assert.equal(
    detectPlanFromSession({ line_items: { data: [{ price: { recurring: { interval: 'year' } } }] } }),
    'annual'
  );
  assert.equal(detectPlanFromSession({ amount_total: 1499 }), 'annual');
  assert.equal(detectPlanFromSession({ amount_total: 199 }), 'monthly');
  assert.equal(await readRawRequestBody({ body: '{"a":1}' }), '{"a":1}');
});

test('api/stripe-webhook restore_email & api/create-portal-session: never trust stale Supabase cache over canceled Stripe sub and select active duplicate customer', async () => {
  const prevKey = process.env.STRIPE_SECRET_KEY;
  const prevSupaUrl = process.env.SUPABASE_URL;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevFetch = globalThis.fetch;
  process.env.STRIPE_SECRET_KEY = 'sk_test_123';
  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service_role_secret';

  let syncedCanceledToSupabase = false;
  try {
    // 1. Canceled on Stripe even though Supabase still had stale active row -> MUST return active: false
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('/v1/customers')) {
        return { ok: true, async json() { return { data: [{ id: 'cus_canceled' }] }; } };
      }
      if (u.includes('/v1/subscriptions')) {
        return { ok: true, async json() { return { data: [{ id: 'sub_old', status: 'canceled' }] }; } };
      }
      if (u.includes('mock.supabase.co') && init?.method === 'POST') {
        const payload = JSON.parse(init.body);
        if (payload.status === 'canceled') syncedCanceledToSupabase = true;
        return { ok: true, async json() { return []; } };
      }
      // If code erroneously queried Supabase GET, it would return stale active!
      return { ok: true, async json() { return [{ email: 'stale@example.com', status: 'active', plan: 'annual' }]; } };
    };
    const resRestore = createMockRes();
    await webhookHandler({ method: 'GET', query: { restore_email: 'stale@example.com' } }, resRestore);
    assert.equal(resRestore.statusCode, 200);
    assert.equal(resRestore.body.active, false);
    assert.equal(syncedCanceledToSupabase, true);

    // 2. Portal session with duplicate customers selects the customer with the active subscription
    let portalCustomerSent = '';
    globalThis.fetch = async (url, init) => {
      const u = String(url);
      if (u.includes('/v1/customers')) {
        return { ok: true, async json() { return { data: [{ id: 'cus_empty' }, { id: 'cus_paid' }] }; } };
      }
      if (u.includes('customer=cus_empty')) {
        return { ok: true, async json() { return { data: [] }; } };
      }
      if (u.includes('customer=cus_paid')) {
        return { ok: true, async json() { return { data: [{ id: 'sub_live', status: 'active' }] }; } };
      }
      if (u.includes('/v1/billing_portal/sessions')) {
        portalCustomerSent = init.body;
        return { ok: true, status: 200, async json() { return { url: 'https://billing.stripe.com/session/123' }; } };
      }
      return { ok: false, status: 404, async json() { return {}; } };
    };
    const resPortal = createMockRes();
    await portalHandler(
      {
        method: 'POST',
        headers: { host: 'my-focus-arena.vercel.app', origin: 'https://evil.com' },
        body: JSON.stringify({ email: 'dup@example.com', returnUrl: 'https://evil.com' }),
      },
      resPortal
    );
    assert.equal(resPortal.statusCode, 200);
    assert.match(portalCustomerSent, /customer=cus_paid/);
    assert.match(portalCustomerSent, /my-focus-arena\.vercel\.app/);
    assert.doesNotMatch(portalCustomerSent, /evil\.com/);
  } finally {
    if (prevKey === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = prevKey;
    if (prevSupaUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevSupaUrl;
    if (prevSupaKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
    globalThis.fetch = prevFetch;
  }
});

test('payments client service: blocks Free Pro URL bypass, builds payment links safely, and supports email restore', async () => {
  assert.equal(resolveBackendOrigin('xakhundx.github.io'), null);
  assert.equal(resolveBackendOrigin('focus-arena.vercel.app'), '');
  assert.equal(
    resolvePaymentEndpoint('/api/stripe-webhook', 'focus-arena.vercel.app'),
    '/api/stripe-webhook'
  );

  assert.equal(
    buildStripePaymentLinkUrl('https://buy.stripe.com/abc', {
      email: 'Fan@Example.com',
      visitorId: 'v123',
    }),
    'https://buy.stripe.com/abc?prefilled_email=fan%40example.com&client_reference_id=v123'
  );
  assert.equal(buildStripePaymentLinkUrl('javascript:alert(1)'), null);

  // Missing or forged session_id must NEVER verify
  const noSession = await verifyStripeCheckoutSession(null, 'focus-arena.vercel.app');
  assert.equal(noSession.status, 'unverified');

  const prevFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { verified: false };
      },
    });
    const fakeSession = await verifyStripeCheckoutSession('cs_test_forged', 'focus-arena.vercel.app');
    assert.equal(fakeSession.status, 'unverified');

    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return { active: true, email: 'paid@example.com', plan: 'monthly' };
      },
    });
    const restored = await restoreProSubscriptionByEmail('paid@example.com', 'focus-arena.vercel.app');
    assert.equal(restored.status, 'active');
    assert.equal(restored.email, 'paid@example.com');
  } finally {
    globalThis.fetch = prevFetch;
  }
});
