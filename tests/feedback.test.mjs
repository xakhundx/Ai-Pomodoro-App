import test from 'node:test';
import assert from 'node:assert/strict';
import feedbackApiHandler, { sanitizeFeedbackPayload } from '../api/feedback.js';
import {
  buildFormSubmitPayload,
  buildOwnerMailtoHref,
  deliverFeedbackSubmission,
  extractValidEmail,
  mergeAdminNotifications,
  syncOwnerInboxFromRemote,
} from '../src/services/feedback.ts';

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

test('extractValidEmail & buildFormSubmitPayload: omits _replyto for Guests and disables FormSubmit captcha', () => {
  assert.equal(extractValidEmail(''), null);
  assert.equal(extractValidEmail('anonymous@gmail.com'), null);
  assert.equal(extractValidEmail('Guest (No Email)'), null);
  assert.equal(extractValidEmail('not-an-email'), null);
  assert.equal(extractValidEmail('  fan@example.com '), 'fan@example.com');

  const guestPayload = buildFormSubmitPayload({
    id: 'fb_guest_1',
    type: 'feedback',
    nickname: 'ShadowMonarch',
    contactEmail: 'anonymous@gmail.com',
    isGuest: true,
    rating: 5,
    message: 'Love the Solo Leveling world!',
    activeTheme: 'Solo Leveling',
    createdAtIso: '2026-12-06T20:00:00.000Z',
    sourceHost: 'xakhundx.github.io',
  });

  assert.equal(guestPayload._captcha, 'false');
  assert.equal('_replyto' in guestPayload, false);
  assert.equal(guestPayload.Sender_Role, 'Guest (No Account)');
  assert.equal(guestPayload.Sender_Contact, 'Guest (No Email Provided)');
  assert.equal(guestPayload.name, 'ShadowMonarch');
  assert.equal(guestPayload.message, 'Love the Solo Leveling world!');

  const signedInPayload = buildFormSubmitPayload({
    id: 'fb_user_2',
    type: 'survey',
    nickname: 'GojoFan',
    contactEmail: 'gojo@example.com',
    isGuest: false,
    rating: 5,
    favoriteTheme: 'Jujutsu Kaisen',
    featureRequest: 'Add Bleach world',
    message: 'Domain backgrounds are awesome',
    activeTheme: 'Jujutsu Kaisen',
    createdAtIso: '2026-12-06T20:05:00.000Z',
  });

  assert.equal(signedInPayload._replyto, 'gojo@example.com');
  assert.equal(signedInPayload.Favorite_Theme, 'Jujutsu Kaisen');
  assert.equal(signedInPayload.Requested_Theme_Or_Feature, 'Add Bleach world');
});

test('deliverFeedbackSubmission: detects FormSubmit activation requirement honestly instead of faking success', async () => {
  const prevFetch = globalThis.fetch;
  try {
    // 1. FormSubmit responds with "needs Activation" -> MUST report delivered: false & needsEmailActivation: true
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          success: 'false',
          message:
            "This form needs Activation. We've sent you an email containing an 'Activate Form' link.",
        };
      },
    });

    const unactivated = await deliverFeedbackSubmission(
      {
        id: 'fb_test_act',
        type: 'feedback',
        nickname: 'PhoneGuest',
        isGuest: true,
        rating: 5,
        message: 'Testing from another device as a guest',
        activeTheme: 'Dragon Ball Super',
        createdAtIso: '2026-12-06T20:10:00.000Z',
      },
      'xakhundx.github.io'
    );

    assert.equal(unactivated.delivered, false);
    assert.equal(unactivated.channels.emailRelay, false);
    assert.equal(unactivated.needsEmailActivation, true);
    assert.equal(unactivated.emailProvider, 'formsubmit');

    // 2. FormSubmit responds with success: "true" -> MUST report delivered: true
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          success: 'true',
          message: 'The form was submitted successfully.',
        };
      },
    });

    const delivered = await deliverFeedbackSubmission(
      {
        id: 'fb_test_ok',
        type: 'feedback',
        nickname: 'PhoneGuest',
        isGuest: true,
        rating: 5,
        message: 'Activated and working!',
        activeTheme: 'Blue Lock',
        createdAtIso: '2026-12-06T20:11:00.000Z',
      },
      'xakhundx.github.io'
    );

    assert.equal(delivered.delivered, true);
    assert.equal(delivered.channels.emailRelay, true);
    assert.equal(delivered.needsEmailActivation, false);
  } finally {
    globalThis.fetch = prevFetch;
  }
});

test('mergeAdminNotifications & buildOwnerMailtoHref: deduplicates cloud+local items, preserves read state, and builds fallback link', () => {
  const merged = mergeAdminNotifications(
    [
      {
        id: 'fb_1',
        type: 'feedback',
        nickname: 'Ammar',
        gmail: 'ammar.akhund2017@gmail.com',
        rating: 5,
        message: 'Self test',
        createdAt: '2026-12-06T19:00:00.000Z',
        createdAtIso: '2026-12-06T19:00:00.000Z',
        read: true,
      },
    ],
    [
      {
        id: 'fb_1',
        type: 'feedback',
        nickname: 'Ammar',
        gmail: 'ammar.akhund2017@gmail.com',
        rating: 5,
        message: 'Self test',
        createdAt: '2026-12-06T19:00:00.000Z',
        createdAtIso: '2026-12-06T19:00:00.000Z',
        read: false,
      },
      {
        id: 'fb_guest_remote',
        type: 'feedback',
        nickname: 'GuestDevice2',
        gmail: 'Guest (No Email)',
        isGuest: true,
        rating: 4,
        message: 'Sent from another phone!',
        createdAt: '2026-12-06T20:30:00.000Z',
        createdAtIso: '2026-12-06T20:30:00.000Z',
        read: false,
      },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'fb_guest_remote');
  assert.equal(merged[0].syncedFromCloud, true);
  assert.equal(merged[0].read, false);
  // Existing local item merged with cloud row must preserve `read: true`
  assert.equal(merged[1].id, 'fb_1');
  assert.equal(merged[1].read, true);
  assert.equal(merged[1].syncedFromCloud, true);

  const mailto = buildOwnerMailtoHref({
    type: 'feedback',
    nickname: 'PhoneGuest',
    isGuest: true,
    rating: 5,
    message: 'Awesome app!',
    activeTheme: 'Last of Us',
  });
  assert.match(mailto, /^mailto:ammar\.akhund2017@gmail\.com\?subject=/);
  assert.match(mailto, /Awesome%20app!/);
});

test('api/feedback: validates Guest payloads, stores in Supabase, emails via Resend, and enforces ADMIN_INBOX_SECRET on GET/PATCH', async () => {
  const bad = sanitizeFeedbackPayload({ message: '   ' });
  assert.ok(bad.error);

  const good = sanitizeFeedbackPayload({
    type: 'feedback',
    nickname: 'GuestPhone',
    contactEmail: 'invalid-email',
    isGuest: true,
    rating: 5,
    message: 'Great Joel orb!',
    activeTheme: 'The Last of Us',
  });
  assert.equal(good.data.contactEmail, 'Guest (No Email)');
  assert.equal(good.data.validEmail, null);
  assert.equal(good.data.isGuest, true);

  const prevSupaUrl = process.env.SUPABASE_URL;
  const prevSupaKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevResend = process.env.RESEND_API_KEY;
  const prevSecret = process.env.ADMIN_INBOX_SECRET;
  const prevFetch = globalThis.fetch;

  process.env.SUPABASE_URL = 'https://mock.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service_role_key';
  process.env.RESEND_API_KEY = 're_test_123';
  process.env.ADMIN_INBOX_SECRET = 'super_secret_owner_token';

  const calls = [];
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    calls.push({ url: u, method: init?.method || 'GET', body: init?.body });
    if (u.includes('mock.supabase.co/rest/v1/focus_feedback') && (init?.method || 'GET') === 'GET') {
      return {
        ok: true,
        status: 200,
        async json() {
          return [
            {
              id: 'fb_remote_1',
              type: 'feedback',
              nickname: 'GuestPhone',
              contact_email: 'Guest (No Email)',
              is_guest: true,
              rating: 5,
              message: 'Great Joel orb!',
              active_theme: 'The Last of Us',
              read: false,
              created_at: '2026-12-06T20:40:00.000Z',
            },
          ];
        },
      };
    }
    return { ok: true, status: 200, async json() { return { id: 'email_1' }; } };
  };

  try {
    // POST Guest feedback -> stores in Supabase AND emails via Resend without reply_to
    const postRes = createMockRes();
    await feedbackApiHandler(
      {
        method: 'POST',
        body: JSON.stringify({
          id: 'fb_remote_1',
          type: 'feedback',
          nickname: 'GuestPhone',
          isGuest: true,
          rating: 5,
          message: 'Great Joel orb!',
          activeTheme: 'The Last of Us',
        }),
      },
      postRes
    );
    assert.equal(postRes.statusCode, 200);
    assert.equal(postRes.body.ok, true);
    assert.equal(postRes.body.storedInCloud, true);
    assert.equal(postRes.body.emailed, true);

    const resendCall = calls.find(c => c.url.includes('api.resend.com'));
    assert.ok(resendCall);
    const resendBody = JSON.parse(resendCall.body);
    assert.equal('reply_to' in resendBody, false);

    // GET without secret -> 401
    const unauthRes = createMockRes();
    await feedbackApiHandler({ method: 'GET', headers: {}, query: {} }, unauthRes);
    assert.equal(unauthRes.statusCode, 401);

    // GET with correct secret -> 200 + Guest item
    const authRes = createMockRes();
    await feedbackApiHandler(
      { method: 'GET', headers: { 'x-admin-secret': 'super_secret_owner_token' }, query: {} },
      authRes
    );
    assert.equal(authRes.statusCode, 200);
    assert.equal(authRes.body.items.length, 1);
    assert.equal(authRes.body.items[0].nickname, 'GuestPhone');
    assert.equal(authRes.body.items[0].isGuest, true);

    // PATCH with correct secret -> marks read in Supabase
    const patchRes = createMockRes();
    await feedbackApiHandler(
      {
        method: 'PATCH',
        headers: { 'x-admin-secret': 'super_secret_owner_token' },
        body: JSON.stringify({ ids: ['fb_remote_1'] }),
      },
      patchRes
    );
    assert.equal(patchRes.statusCode, 200);
    assert.equal(patchRes.body.ok, true);

    // Client syncOwnerInboxFromRemote handles 401 cleanly
    globalThis.fetch = async () => ({
      ok: false,
      status: 401,
      async json() {
        return { error: 'Unauthorized' };
      },
    });
    const sync401 = await syncOwnerInboxFromRemote('focus-arena.vercel.app', 'wrong');
    assert.equal(sync401.source, 'api');
    assert.match(sync401.error || '', /Admin Inbox Secret/i);
  } finally {
    if (prevSupaUrl === undefined) delete process.env.SUPABASE_URL;
    else process.env.SUPABASE_URL = prevSupaUrl;
    if (prevSupaKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSupaKey;
    if (prevResend === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = prevResend;
    if (prevSecret === undefined) delete process.env.ADMIN_INBOX_SECRET;
    else process.env.ADMIN_INBOX_SECRET = prevSecret;
    globalThis.fetch = prevFetch;
  }
});
