// Surgical regression coverage for optional account email: no real API, mail or KV writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const code = fs.readFileSync(path.join(__dirname, '../webhook-worker/src/notification_delivery.js'), 'utf8');
  const { deliverNotices } = await import('data:text/javascript;charset=utf-8,' + encodeURIComponent(code));
  const originalFetch = global.fetch;
  const now = Math.floor(Date.now() / 1000);

  function setup(preferences, brokenPreferenceLookup = false) {
    const values = new Map();
    let mailSent = 0;
    let identityLookups = 0;
    for (const userId of ['user_TESTA', 'user_TESTB']) {
      const eventId = 'test-' + userId;
      const eventKey = `account-event:${userId}:0000000000000:${eventId}`;
      const outboxKey = `email-outbox:${userId}:${eventId}`;
      values.set(eventKey, JSON.stringify({ id: eventId, at: new Date(now * 1000).toISOString(),
        title: 'Optional test notice', detail: 'Mock event', notify: true }));
      values.set(outboxKey, JSON.stringify({ userId, eventId, eventKey,
        status: 'pending', attempts: 0, nextAttemptAt: 0 }));
      if (preferences[userId] !== undefined)
        values.set(`account-email-opt-in:${userId}`, preferences[userId]);
    }
    const kv = {
      async get(key) {
        if (brokenPreferenceLookup && key.startsWith('account-email-opt-in:')) throw Error('KV offline');
        return values.get(key) ?? null;
      },
      async put(key, value) { values.set(key, value); },
      async list({ prefix }) {
        return { keys: [...values.keys()].filter(key => key.startsWith(prefix)).map(name => ({ name })),
          list_complete: true };
      }
    };
    global.fetch = async url => {
      if (url.startsWith('https://api.clerk.com/')) {
        identityLookups++;
        const userId = decodeURIComponent(url.split('/').pop());
        return { ok: true, async json() { return {
          id: userId, primary_email_address_id: 'em_1',
          email_addresses: [{ id: 'em_1', email_address: 'verified@example.com',
            verification: { status: 'verified' } }]
        }; } };
      }
      if (url === 'https://api.resend.com/emails') {
        mailSent++;
        return { ok: true, async json() { return { id: 'email_' + mailSent }; } };
      }
      throw Error('Unexpected fetch: ' + url);
    };
    const env = { PIXELPING_KV: kv, EMAIL_NOTIFICATIONS_ENABLED: 'true',
      EMAIL_NOTIFICATIONS_START_AT: String(now - 60), EMAIL_FROM_ADDRESS: 'test@example.com',
      RESEND_API_KEY: 'dummy', CLERK_SECRET_KEY: 'dummy' };
    return { env, values, sent: () => mailSent, clerk: () => identityLookups };
  }

  function status(test, userId) {
    return JSON.parse(test.values.get(`email-outbox:${userId}:test-${userId}`)).status;
  }

  try {
    {
      const t = setup({});
      await deliverNotices(t.env, now);
      assert.equal(t.sent(), 0, 'missing opt-in must send nothing');
      assert.equal(status(t, 'user_TESTA'), 'skipped');
      assert.equal(status(t, 'user_TESTB'), 'skipped');
      assert.equal(t.clerk(), 0, 'no address lookup without opt-in');
      assert.ok(t.values.has('account-event:user_TESTA:0000000000000:test-user_TESTA'),
        'in-app event history must remain intact');
    }
    {
      const t = setup({ user_TESTA: 'true', user_TESTB: 'false' });
      await deliverNotices(t.env, now);
      assert.equal(t.sent(), 1, 'one opted-in account gets exactly one email');
      assert.equal(status(t, 'user_TESTA'), 'accepted');
      assert.equal(status(t, 'user_TESTB'), 'skipped');
    }
    {
      const t = setup({ user_TESTA: 'true', user_TESTB: 'true' }, true);
      await deliverNotices(t.env, now);
      assert.equal(t.sent(), 0, 'KV failure must never imply permission');
      assert.equal(status(t, 'user_TESTA'), 'retry');
      assert.equal(status(t, 'user_TESTB'), 'retry');
    }
    {
      const t = setup({ user_TESTA: 'true' });
      t.env.EMAIL_NOTIFICATIONS_ENABLED = 'false';
      const result = await deliverNotices(t.env, now);
      assert.equal(result.configured, false);
      assert.equal(t.sent(), 0, 'global emergency off remains effective');
    }
    console.log('Optional account email regression tests passed');
  } finally {
    global.fetch = originalFetch;
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
