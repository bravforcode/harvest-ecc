/* Harvest Trend · รู้ทันราคา — web-push sendPushes retry/backoff tests (node, zero deps) */
'use strict';
const assert = require('assert');
const { sendPushes, _internals } = require('../api/push.js');

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

/* isolated store: delete Supabase env so sendPushes uses the in-memory Map
   fallback (deterministic), and give it fake VAPID keys + a near-zero
   backoff schedule so retry tests don't sleep. */
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SERVICE_ROLE_KEY;
process.env.VAPID_PUBLIC_KEY = 'pub';
process.env.VAPID_PRIVATE_KEY = 'priv';
_internals.retryDelays = [5, 10];
_internals.minIntervalMs = 0; // no cooldown unless a test sets one

const PRICES = [{ crop: 'rice', prov: 'rg:north', price: 10, unit: 'บาท/กก.' }];
async function fetchPrices(){ return PRICES; }

/* scripted fake web-push: steps is an array where each entry is
   'ok' | number (statusCode) | 'net' (network error, no statusCode) */
function makeWebpush(steps){
  const calls = [];
  const wp = {
    calls,
    setVapidDetails(){},
    async sendNotification(sub, payload){
      calls.push({ sub, payload });
      const step = steps.length ? steps.shift() : 'ok';
      if(step === 'ok') return;
      if(step === 'net'){
        const e = new Error('network error');
        throw e;
      }
      if(step === 'undef') throw undefined; // pathological throw
      const e = new Error('push service error ' + step);
      e.statusCode = step;
      throw e;
    }
  };
  return wp;
}

function seedSub(endpoint, threshold = { p: 'rg:north', c: 'rice', price: 5 }, lastSentAt, reAlertCount, reAlertInterval){
  _internals.subs.set(endpoint, {
    sub: { endpoint, p256dh: 'c2VjcmV0', auth: 'c2VjcmV0' },
    threshold,
    ...(lastSentAt !== undefined ? { lastSentAt } : {}),
    ...(reAlertCount !== undefined ? { reAlertCount } : {}),
    ...(reAlertInterval !== undefined ? { reAlertInterval } : {})
  });
}

/* scripted fake Supabase client for the sb path: returns rows from
   select().not().limit(), and records update()/delete() calls as
   {col, val} (eq(col, val) takes TWO args — column name + value) */
function makeFakeSb(rows){
  const calls = { update: [], del: [] };
  const sb = {
    calls,
    from(){ return this; },
    select(){ return this; },
    not(){ return this; },
    limit(){ return { data: rows, error: null }; },
    update(upd){ return { eq(col, val){ calls.update.push({ upd, col, val }); return { error: null }; } }; },
    delete(){ return { eq(col, val){ calls.del.push({ col, val }); return { error: null }; } }; }
  };
  return sb;
}

/* a TypeError (programmer error, no statusCode / no network signature) —
   must NOT be treated as transient after the isTransientError narrowing */
function makeWebpushTypeError(){
  const calls = [];
  return {
    calls,
    setVapidDetails(){},
    async sendNotification(){ calls.push(1); throw new TypeError('webpush.sendNotification is not a function'); }
  };
}

(async () => {
  console.log('sendPushes retry/backoff:');

  /* 1. first-attempt success — no retry, threshold kept (periodic) */
  _internals.subs.clear();
  const wp1 = makeWebpush(['ok']);
  _internals.webpush = wp1;
  seedSub('ep-ok');
  let r = await sendPushes(fetchPrices);
  ok('success: sent=1 checked=1 errors=[]', r.sent === 1 && r.checked === 1 && r.errors.length === 0);
  ok('success: exactly one send attempt', wp1.calls.length === 1);
  ok('success: threshold KEPT (periodic) + lastSentAt stamped', _internals.subs.get('ep-ok').threshold !== null && typeof _internals.subs.get('ep-ok').lastSentAt === 'number');
  ok('first send payload says ถึงเป้าหมาย', wp1.calls[0].payload.includes('ถึงเป้าหมาย'));

  /* 2. transient 503 ×2 then success → retried and delivered */
  _internals.subs.clear();
  const wp2 = makeWebpush([503, 503, 'ok']);
  _internals.webpush = wp2;
  seedSub('ep-503');
  r = await sendPushes(fetchPrices);
  ok('503 recovered: sent=1 errors=[]', r.sent === 1 && r.errors.length === 0);
  ok('503 recovered: 3 attempts (1 + 2 retries)', wp2.calls.length === 3);
  ok('503 recovered: threshold kept + lastSentAt stamped', _internals.subs.get('ep-503').threshold !== null && typeof _internals.subs.get('ep-503').lastSentAt === 'number');

  /* 3. transient 429 then success → retried */
  _internals.subs.clear();
  const wp3 = makeWebpush([429, 'ok']);
  _internals.webpush = wp3;
  seedSub('ep-429');
  r = await sendPushes(fetchPrices);
  ok('429 recovered: sent=1, 2 attempts', r.sent === 1 && wp3.calls.length === 2 && r.errors.length === 0);

  /* 4. network error (no statusCode) is transient → retried, recovers */
  _internals.subs.clear();
  const wp4 = makeWebpush(['net', 'ok']);
  _internals.webpush = wp4;
  seedSub('ep-net');
  r = await sendPushes(fetchPrices);
  ok('network error: treated as transient, sent=1, 2 attempts', r.sent === 1 && wp4.calls.length === 2 && r.errors.length === 0);

  /* 5. persistent 503 → retries exhausted, error surfaced, sub KEPT */
  _internals.subs.clear();
  const wp5 = makeWebpush([503, 503, 503]);
  _internals.webpush = wp5;
  seedSub('ep-503-fail');
  r = await sendPushes(fetchPrices);
  ok('503 exhausted: sent=0 checked=1', r.sent === 0 && r.checked === 1);
  ok('503 exhausted: exactly 3 attempts (1 + 2 retries)', wp5.calls.length === 3);
  ok('503 exhausted: error surfaced with retry count', r.errors.length === 1 && /\(retried 2x\)/.test(r.errors[0]));
  ok('503 exhausted: sub NOT dropped, threshold kept for next cron', _internals.subs.has('ep-503-fail') && _internals.subs.get('ep-503-fail').threshold !== null);

  /* 6. 404 → dropped immediately (expired), no retry, no error entry */
  _internals.subs.clear();
  const wp6 = makeWebpush([404]);
  _internals.webpush = wp6;
  seedSub('ep-404');
  r = await sendPushes(fetchPrices);
  ok('404: single attempt (no retry)', wp6.calls.length === 1);
  ok('404: sent=0 errors=[] (silent drop)', r.sent === 0 && r.errors.length === 0);
  ok('404: sub removed from store', !_internals.subs.has('ep-404'));

  /* 7. 410 → dropped immediately like 404 */
  _internals.subs.clear();
  const wp7 = makeWebpush([410]);
  _internals.webpush = wp7;
  seedSub('ep-410');
  r = await sendPushes(fetchPrices);
  ok('410: single attempt, sub removed', wp7.calls.length === 1 && !_internals.subs.has('ep-410'));

  /* 8. 400 (non-transient) → no retry, error surfaced, sub kept */
  _internals.subs.clear();
  const wp8 = makeWebpush([400]);
  _internals.webpush = wp8;
  seedSub('ep-400');
  r = await sendPushes(fetchPrices);
  ok('400: single attempt (no retry)', wp8.calls.length === 1);
  ok('400: error surfaced without retry note', r.errors.length === 1 && !/retried/.test(r.errors[0]));
  ok('400: sub kept', _internals.subs.has('ep-400'));

  /* 9. price below threshold → skipped, no send at all */
  _internals.subs.clear();
  const wp9 = makeWebpush(['ok']);
  _internals.webpush = wp9;
  seedSub('ep-low', { p: 'rg:north', c: 'rice', price: 999 }); // 10 < 999
  r = await sendPushes(fetchPrices);
  ok('below threshold: sent=0 checked=1, no send call', r.sent === 0 && r.checked === 1 && wp9.calls.length === 0);
  ok('below threshold: threshold kept', _internals.subs.get('ep-low').threshold !== null);

  /* 10. mixed: one success + one exhausted → per-sub outcome isolated */
  _internals.subs.clear();
  const wp10 = makeWebpush([503, 503, 503, 'ok']);
  _internals.webpush = wp10;
  seedSub('ep-a');                       // will exhaust (503×3)
  seedSub('ep-b');                       // will succeed (ok)
  r = await sendPushes(fetchPrices);
  ok('mixed: sent=1 checked=2 errors=1', r.sent === 1 && r.checked === 2 && r.errors.length === 1);
  ok('mixed: failing sub kept; success sub threshold kept + stamped', _internals.subs.has('ep-a') && _internals.subs.get('ep-b').threshold !== null && typeof _internals.subs.get('ep-b').lastSentAt === 'number');

  /* 11. programmer error (TypeError) → NOT transient → single attempt, no retry */
  _internals.subs.clear();
  const wp11 = makeWebpushTypeError();
  _internals.webpush = wp11;
  seedSub('ep-typeerr');
  r = await sendPushes(fetchPrices);
  ok('TypeError: single attempt (not retried as transient)', wp11.calls.length === 1);
  ok('TypeError: error surfaced without retried note', r.sent === 0 && r.errors.length === 1 && !/retried/.test(r.errors[0]));
  ok('TypeError: sub kept', _internals.subs.has('ep-typeerr'));

  /* 12. Supabase path — success stamps last_sent_at via update() */
  _internals.subs.clear();
  const rows = [{ endpoint: 'ep-sb', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5 }];
  const fakesb = makeFakeSb(rows);
  _internals.supabaseClient = fakesb;
  _internals.webpush = makeWebpush(['ok']);
  r = await sendPushes(fetchPrices);
  ok('sb success: sent=1 errors=[]', r.sent === 1 && r.errors.length === 0);
  ok('sb success: last_sent_at stamped via update() (threshold kept)', fakesb.calls.update.length === 1 && typeof fakesb.calls.update[0].upd.last_sent_at === 'string' && fakesb.calls.update[0].upd.threshold_price === undefined && fakesb.calls.update[0].col === 'endpoint' && fakesb.calls.update[0].val === 'ep-sb');
  ok('sb success: no delete()', fakesb.calls.del.length === 0);

  /* 13. Supabase path — 404 drops via delete(), no update */
  _internals.subs.clear();
  const fakesb2 = makeFakeSb(rows);
  _internals.supabaseClient = fakesb2;
  _internals.webpush = makeWebpush([404]);
  r = await sendPushes(fetchPrices);
  ok('sb 404: sent=0 errors=[]', r.sent === 0 && r.errors.length === 0);
  ok('sb 404: sub deleted via delete()', fakesb2.calls.del.length === 1 && fakesb2.calls.del[0].col === 'endpoint' && fakesb2.calls.del[0].val === 'ep-sb');
  ok('sb 404: no update()', fakesb2.calls.update.length === 0);

  /* 14. Supabase path — exhausted 503 → sub KEPT (no update/delete), error surfaced */
  _internals.subs.clear();
  const fakesb3 = makeFakeSb(rows);
  _internals.supabaseClient = fakesb3;
  _internals.webpush = makeWebpush([503, 503, 503]);
  r = await sendPushes(fetchPrices);
  ok('sb 503 exhausted: sent=0 error with retried note', r.sent === 0 && r.errors.length === 1 && /retried 2x/.test(r.errors[0]));
  ok('sb 503 exhausted: NO update() and NO delete() (kept for next cron)', fakesb3.calls.update.length === 0 && fakesb3.calls.del.length === 0);
  _internals.supabaseClient = null;

  /* 15. Supabase path — transient 503 recovered → exactly one update(), no delete() */
  _internals.subs.clear();
  const fakesb4 = makeFakeSb(rows);
  _internals.supabaseClient = fakesb4;
  const wpsb4 = makeWebpush([503, 503, 'ok']);
  _internals.webpush = wpsb4;
  r = await sendPushes(fetchPrices);
  ok('sb 503 recovered: sent=1 errors=[]', r.sent === 1 && r.errors.length === 0);
  ok('sb 503 recovered: 3 attempts (1 + 2 retries)', wpsb4.calls.length === 3);
  ok('sb 503 recovered: exactly one update() stamping last_sent_at, no delete()', fakesb4.calls.update.length === 1 && typeof fakesb4.calls.update[0].upd.last_sent_at === 'string' && fakesb4.calls.update[0].val === 'ep-sb' && fakesb4.calls.del.length === 0);

  /* 16. periodic cooldown (memory): recent lastSentAt → skip re-alert */
  _internals.supabaseClient = null; // force memory path (test 15 left a fake sb)
  _internals.subs.clear();
  _internals.minIntervalMs = 5000;
  const wpP1 = makeWebpush(['ok']);
  _internals.webpush = wpP1;
  seedSub('ep-recent', { p: 'rg:north', c: 'rice', price: 5 }, Date.now() - 1000);
  r = await sendPushes(fetchPrices);
  ok('cooldown: skipped (checked=1 sent=0, no send call)', r.checked === 1 && r.sent === 0 && wpP1.calls.length === 0);
  ok('cooldown: threshold untouched', _internals.subs.get('ep-recent').threshold !== null);

  /* 17. periodic re-alert (memory): stale lastSentAt → sends again, threshold kept */
  _internals.subs.clear();
  _internals.minIntervalMs = 5000; // explicit precondition (not inherited)
  const wpP2 = makeWebpush(['ok']);
  _internals.webpush = wpP2;
  seedSub('ep-stale', { p: 'rg:north', c: 'rice', price: 5 }, Date.now() - 26 * 60 * 60 * 1000);
  r = await sendPushes(fetchPrices);
  ok('re-alert: sent again for stale lastSentAt', r.sent === 1 && wpP2.calls.length === 1);
  ok('re-alert: threshold KEPT + lastSentAt refreshed', _internals.subs.get('ep-stale').threshold !== null && _internals.subs.get('ep-stale').lastSentAt >= Date.now() - 5000);
  ok('re-alert payload says ยังอยู่เหนือเกณฑ์ (not ถึงเป้าหมาย)', wpP2.calls[0].payload.includes('ยังอยู่เหนือเกณฑ์') && !wpP2.calls[0].payload.includes('ถึงเป้าหมาย'));
  _internals.minIntervalMs = 0; // restore no-cooldown for remaining tests

  /* 18. periodic (Supabase path): recent last_sent_at → skip; stale → re-alert */
  _internals.subs.clear();
  _internals.minIntervalMs = 5000;
  const recentRows = [{ endpoint: 'ep-sb-recent', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5, last_sent_at: new Date(Date.now() - 1000).toISOString() }];
  const fakesb5 = makeFakeSb(recentRows);
  _internals.supabaseClient = fakesb5;
  const wpP3 = makeWebpush(['ok']);
  _internals.webpush = wpP3;
  r = await sendPushes(fetchPrices);
  ok('sb cooldown: skipped (no send, no update())', r.sent === 0 && wpP3.calls.length === 0 && fakesb5.calls.update.length === 0);

  _internals.subs.clear();
  const staleRows = [{ endpoint: 'ep-sb-stale', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5, last_sent_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString() }];
  const fakesb6 = makeFakeSb(staleRows);
  _internals.supabaseClient = fakesb6;
  const wpP4 = makeWebpush(['ok']);
  _internals.webpush = wpP4;
  r = await sendPushes(fetchPrices);
  ok('sb re-alert: sent + last_sent_at stamped via update()', r.sent === 1 && fakesb6.calls.update.length === 1 && typeof fakesb6.calls.update[0].upd.last_sent_at === 'string' && fakesb6.calls.update[0].upd.threshold_price === undefined);
  _internals.supabaseClient = null;
  _internals.minIntervalMs = 0; // restore no-cooldown

  /* 19. re-alert cap (memory): reAlertCount at max → skipped even with stale lastSentAt */
  _internals.supabaseClient = null; // force memory path
  _internals.subs.clear();
  _internals.minIntervalMs = 5000;
  const wpC1 = makeWebpush(['ok']);
  _internals.webpush = wpC1;
  seedSub('ep-capped', { p: 'rg:north', c: 'rice', price: 5 }, Date.now() - 26 * 60 * 60 * 1000, 3);
  r = await sendPushes(fetchPrices);
  ok('cap: skipped (checked=1 sent=0, no send call)', r.checked === 1 && r.sent === 0 && wpC1.calls.length === 0);
  ok('cap: threshold kept for the next crossing', _internals.subs.get('ep-capped').threshold !== null);

  /* 20. re-alert reset (memory): price drops below threshold → counter back to 0 */
  _internals.subs.clear();
  const wpC2 = makeWebpush(['ok']);
  _internals.webpush = wpC2;
  seedSub('ep-reset', { p: 'rg:north', c: 'rice', price: 999 }, Date.now() - 26 * 60 * 60 * 1000, 3); // 10 < 999
  r = await sendPushes(fetchPrices);
  ok('reset: no send (below threshold)', r.sent === 0 && wpC2.calls.length === 0);
  ok('reset: reAlertCount back to 0', _internals.subs.get('ep-reset').reAlertCount === 0);

  /* 21. re-alert increment (memory): count 2 → sends → count 3 */
  _internals.subs.clear();
  _internals.minIntervalMs = 5000; // explicit precondition (not inherited from test 19)
  const wpC3 = makeWebpush(['ok']);
  _internals.webpush = wpC3;
  seedSub('ep-inc', { p: 'rg:north', c: 'rice', price: 5 }, Date.now() - 26 * 60 * 60 * 1000, 2);
  r = await sendPushes(fetchPrices);
  ok('increment: sent=1', r.sent === 1 && wpC3.calls.length === 1);
  ok('increment: reAlertCount bumped to 3', _internals.subs.get('ep-inc').reAlertCount === 3);
  _internals.minIntervalMs = 0; // restore no-cooldown

  /* 22. re-alert cap (Supabase path): re_alert_count at max → skipped, no update() */
  _internals.subs.clear();
  _internals.minIntervalMs = 5000; // explicit precondition
  const cappedRow = [{ endpoint: 'ep-sb-capped', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5, last_sent_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(), re_alert_count: 3 }];
  const fakesb7 = makeFakeSb(cappedRow);
  _internals.supabaseClient = fakesb7;
  const wpC4 = makeWebpush(['ok']);
  _internals.webpush = wpC4;
  r = await sendPushes(fetchPrices);
  ok('sb cap: skipped (no send, no update())', r.sent === 0 && wpC4.calls.length === 0 && fakesb7.calls.update.length === 0);

  /* 23. re-alert reset (Supabase path): below threshold → update() resets count */
  _internals.subs.clear();
  const resetRow = [{ endpoint: 'ep-sb-reset', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 999, last_sent_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(), re_alert_count: 3 }];
  const fakesb8 = makeFakeSb(resetRow);
  _internals.supabaseClient = fakesb8;
  const wpC5 = makeWebpush(['ok']);
  _internals.webpush = wpC5;
  r = await sendPushes(fetchPrices);
  ok('sb reset: no send, update() resets re_alert_count to 0', r.sent === 0 && wpC5.calls.length === 0 && fakesb8.calls.update.length === 1 && fakesb8.calls.update[0].upd.re_alert_count === 0);

  /* 24. re-alert increment (Supabase path): send → update() stamps last_sent_at + count+1 */
  _internals.subs.clear();
  const incRow = [{ endpoint: 'ep-sb-inc', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5, last_sent_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(), re_alert_count: 2 }];
  const fakesb9 = makeFakeSb(incRow);
  _internals.supabaseClient = fakesb9;
  const wpC6 = makeWebpush(['ok']);
  _internals.webpush = wpC6;
  r = await sendPushes(fetchPrices);
  ok('sb increment: sent=1, update() stamps last_sent_at + re_alert_count=3', r.sent === 1 && fakesb9.calls.update.length === 1 && typeof fakesb9.calls.update[0].upd.last_sent_at === 'string' && fakesb9.calls.update[0].upd.re_alert_count === 3);
  _internals.supabaseClient = null;
  _internals.minIntervalMs = 0; // restore no-cooldown

  /* 25. weekly cooldown (memory): reAlertInterval 'weekly' + 2-day-old stamp → skipped (7-day gap) */
  _internals.supabaseClient = null; // force memory path
  _internals.subs.clear();
  const wpW1 = makeWebpush(['ok']);
  _internals.webpush = wpW1;
  seedSub('ep-weekly-recent', { p: 'rg:north', c: 'rice', price: 5 }, Date.now() - 2 * 24 * 60 * 60 * 1000, 1, 'weekly');
  r = await sendPushes(fetchPrices);
  ok('weekly: 2-day-old stamp skipped (7-day gap), no send call', r.checked === 1 && r.sent === 0 && wpW1.calls.length === 0);
  ok('weekly: threshold untouched', _internals.subs.get('ep-weekly-recent').threshold !== null);

  /* 26. weekly re-alert (memory): 8-day-old stamp → sends again */
  _internals.subs.clear();
  const wpW2 = makeWebpush(['ok']);
  _internals.webpush = wpW2;
  seedSub('ep-weekly-stale', { p: 'rg:north', c: 'rice', price: 5 }, Date.now() - 8 * 24 * 60 * 60 * 1000, 1, 'weekly');
  r = await sendPushes(fetchPrices);
  ok('weekly: 8-day-old stamp re-alerts', r.sent === 1 && wpW2.calls.length === 1);
  ok('weekly: lastSentAt refreshed', _internals.subs.get('ep-weekly-stale').lastSentAt >= Date.now() - 5000);

  /* 27. weekly (Supabase path): recent → skip; stale → re-alert with update() */
  _internals.subs.clear();
  const weeklyRecent = [{ endpoint: 'ep-sb-weekly-recent', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5, last_sent_at: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(), re_alert_count: 1, re_alert_interval: 'weekly' }];
  const fakesb10 = makeFakeSb(weeklyRecent);
  _internals.supabaseClient = fakesb10;
  const wpW3 = makeWebpush(['ok']);
  _internals.webpush = wpW3;
  r = await sendPushes(fetchPrices);
  ok('sb weekly: 2-day-old stamp skipped (no send, no update())', r.sent === 0 && wpW3.calls.length === 0 && fakesb10.calls.update.length === 0);

  _internals.subs.clear();
  const weeklyStale = [{ endpoint: 'ep-sb-weekly-stale', p256dh: 'c2VjcmV0', auth: 'c2VjcmV0', crop: 'rice', province: 'rg:north', threshold_price: 5, last_sent_at: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(), re_alert_count: 1, re_alert_interval: 'weekly' }];
  const fakesb11 = makeFakeSb(weeklyStale);
  _internals.supabaseClient = fakesb11;
  const wpW4 = makeWebpush(['ok']);
  _internals.webpush = wpW4;
  r = await sendPushes(fetchPrices);
  ok('sb weekly: 8-day-old stamp re-alerts + stamps last_sent_at', r.sent === 1 && wpW4.calls.length === 1 && fakesb11.calls.update.length === 1 && typeof fakesb11.calls.update[0].upd.last_sent_at === 'string');
  _internals.supabaseClient = null;

  /* 28. run-wide retry budget caps backoff → fail fast when budget spent */
  _internals.subs.clear();
  _internals.retryDelays = [400, 1200]; // realistic delays
  _internals.retryBudgetMs = 1;         // budget spent instantly
  const wpB1 = makeWebpush([503, 503, 503]);
  _internals.webpush = wpB1;
  seedSub('ep-budget');
  r = await sendPushes(fetchPrices);
  ok('budget: single attempt (no backoff slept)', wpB1.calls.length === 1);
  ok('budget: error surfaced WITHOUT retried note', r.sent === 0 && r.errors.length === 1 && !/retried/.test(r.errors[0]));
  ok('budget: sub kept for next cron', _internals.subs.has('ep-budget'));
  _internals.retryDelays = [5, 10]; // restore fast test delays
  _internals.retryBudgetMs = 8000;   // restore real budget

  /* 29. throw undefined (pathological) → treated as permanent, single attempt */
  _internals.subs.clear();
  const wpB2 = makeWebpush(['undef']);
  _internals.webpush = wpB2;
  seedSub('ep-undef');
  r = await sendPushes(fetchPrices);
  ok('throw undefined: single attempt (not retried)', wpB2.calls.length === 1);
  ok('throw undefined: error surfaced, sub kept', r.sent === 0 && r.errors.length === 1 && _internals.subs.has('ep-undef'));

  /* 30. no VAPID keys → honest not_configured (no crash) */
  _internals.subs.clear();
  delete process.env.VAPID_PUBLIC_KEY;
  _internals.webpush = makeWebpush(['ok']);
  r = await sendPushes(fetchPrices);
  ok('no VAPID keys: sent=0 + note', r.sent === 0 && typeof r.note === 'string');

  _internals.webpush = null;
  _internals.supabaseClient = null;
  _internals.retryDelays = [400, 1200]; // restore real backoff
  _internals.retryBudgetMs = 8000;      // restore real budget
  _internals.minIntervalMs = 20 * 60 * 60 * 1000; // restore real cooldown

  console.log('\npush.test.js: ' + n + ' checks OK');
})().catch(e => { console.error('FAIL: ' + e); process.exit(1); });
