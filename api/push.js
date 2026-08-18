/*
  Harvest Trend · รู้ทันราคา — web push subscription registry (Vercel serverless).

  POST /api/push
    { sub: { endpoint, p256dh, auth }, threshold?: { p, c, price } }  → register
    { unsub: true, sub: { endpoint } }                                → remove

  Storage: Supabase `push_subs` table (server-managed, RLS deny-all, accessed
  with the service-role key from SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
  Falls back to a module-level Map (in-memory, per instance) when those env
  vars are missing — honest degradation, same as before.

  Exports sendPushes(fetchPrices) for the daily cron (api/push-check.js).
*/
'use strict';

const { captureError } = require('./_sentry.js');

const MAX_SUBS = 100;
const memSubs = new Map(); // fallback store: endpoint -> { sub, threshold }

/* Module internals + test seams (see tests/push.test.js): the in-memory
   fallback store, an injectable web-push so unit tests don't need a real
   one, and the retry backoff schedule (ms between attempts). */
const _internals = {
  subs: memSubs,
  webpush: null,             // test seam: fake web-push module
  supabaseClient: null,      // test seam: fake Supabase client (sendPushes)
  retryDelays: [400, 1200],  // backoff before retry 1 and retry 2 (2 retries max)
  retryBudgetMs: 8000,       // hard cap on TOTAL backoff across one sendPushes run
  minIntervalMs: 20 * 60 * 60 * 1000, // periodic: re-alert at most every 20h per sub (default, 'daily')
  weeklyIntervalMs: 7 * 24 * 60 * 60 * 1000 - 4 * 60 * 60 * 1000, // 'weekly': 7 days minus 4h jitter margin (cron runs daily)
  maxReAlerts: 3             // periodic: stop after this many alerts per above-threshold period
};

/* Transient push-service failures worth retrying: rate-limit (429), 5xx
   service outages, and network-level errors (no statusCode — ECONNRESET /
   timeouts from the transport layer). 404/410 are permanent (subscription
   expired/removed) — handled by dropping the sub, never retried.

   StatusCode-less PROGRAMMER errors (TypeError, bad arguments, throw
   undefined) are NOT treated as transient — retrying them would just waste
   the backoff budget and fail identically. */
const NET_ERROR_CODE = /^(ECONN|ETIMEDOUT|ENOTFOUND|EPIPE|EAI_AGAIN|UND_ERR)/i;
const NET_ERROR_MSG = /network|socket|timed out|ETIMEDOUT|ECONN|fetch failed|ERR_HTTP2/i;
function isTransientError(err){
  if(!err) return false;
  const c = Number(err.statusCode);
  if(Number.isFinite(c) && c > 0) return c === 429 || (c >= 500 && c <= 599);
  return NET_ERROR_CODE.test(String(err.code || '')) || NET_ERROR_MSG.test(String(err.message || ''));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* VAPID keys from the Vercel dashboard sometimes carry trailing whitespace /
   quote characters (e.g. pasted as "KEY\r\n" or "KEY"). web-push rejects
   anything that isn't strict URL-safe base64, so normalize before use. */
function cleanVapidKey(v){
  return String(v || '').replace(/[\r\n"]/g, '').trim();
}

function readBody(req){
  let raw;
  if(typeof req.body === 'string') raw = req.body;
  else if(Buffer.isBuffer(req.body)) raw = req.body.toString('utf8');
  else if(req.body && typeof req.body === 'object') raw = JSON.stringify(req.body);
  else raw = '';
  try{ return JSON.parse(raw); }catch{ return null; }
}

async function getClient(){
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url || !key) return null;
  try{
    const { createClient } = require('@supabase/supabase-js');
    return createClient(url, key, { auth: { persistSession: false } });
  }catch{ return null; }
}

async function subCount(sb){
  if(sb){
    const { count, error } = await sb.from('push_subs').select('endpoint', { count: 'exact', head: true });
    return error ? -1 : (count ?? 0);
  }
  return memSubs.size;
}

module.exports = async function handler(req, res){
  if(req.method !== 'POST'){
    return res.status(405).json({ error: 'method not allowed' });
  }
  if(!process.env.VAPID_PRIVATE_KEY){
    return res.status(501).json({ ok: false, reason: 'not_configured' });
  }
  const body = readBody(req);
  if(!body || typeof body !== 'object'){
    return res.status(400).json({ ok: false, error: 'bad json' });
  }

  const sb = await getClient();

  if(body.unsub){
    const endpoint = body.sub && typeof body.sub.endpoint === 'string' ? body.sub.endpoint : null;
    if(endpoint){
      if(sb){
        await sb.from('push_subs').delete().eq('endpoint', endpoint);
      }else{
        memSubs.delete(endpoint);
      }
    }
    return res.status(200).json({ ok: true, count: await subCount(sb) });
  }

  const s = body.sub;
  if(!s || typeof s.endpoint !== 'string' || typeof s.p256dh !== 'string' || typeof s.auth !== 'string'){
    return res.status(400).json({ ok: false, error: 'sub {endpoint,p256dh,auth} required' });
  }
  const threshold = (body.threshold && typeof body.threshold === 'object' && body.threshold.price > 0)
    ? { p: String(body.threshold.p), c: String(body.threshold.c), price: Number(body.threshold.price) }
    : null;
  /* owner for per-user RLS (see migration 20260817020000_push_subs_user_rls.sql):
     the client passes its own Supabase auth uid (anon session). Prototype-level
     trust: we validate the shape, not the signature — a forged uid only ever
     misattributes a subscription, never escalates read/write on someone else's
     rows, because RLS still gates every client query by auth.uid(). */
  const userId = (typeof body.userId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.userId))
    ? body.userId
    : null;

  if(sb){
    const { error } = await sb.from('push_subs').upsert({
      endpoint: s.endpoint,
      p256dh: s.p256dh,
      auth: s.auth,
      user_id: userId,
      crop: threshold ? threshold.c : null,
      province: threshold ? threshold.p : null,
      threshold_price: threshold ? threshold.price : null
    });
    if(error) return res.status(500).json({ ok: false, error: 'upsert failed' });
    return res.status(200).json({ ok: true, count: await subCount(sb), updated: false });
  }

  const existing = memSubs.get(s.endpoint);
  memSubs.set(s.endpoint, { sub: { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth }, threshold });
  while(memSubs.size > MAX_SUBS){
    const oldest = memSubs.keys().next().value;
    if(oldest === undefined) break;
    memSubs.delete(oldest);
  }
  return res.status(200).json({ ok: true, count: memSubs.size, updated: !!existing });
};

/*
  Cron helper (used by api/push-check.js): for every registered subscription
  with a threshold, fetch current prices once and notify when the target is
  crossed (current price >= threshold). PERIODIC (replaces one-shot): the
  threshold is KEPT after a successful send and last_sent_at is stamped, so
  later cron runs re-alert while the price stays above the target — at most
  once per minIntervalMs (default 20h). CAP: each sub also carries
  re_alert_count; after maxReAlerts alerts in one above-threshold period
  (default 3), sendPushes stops until the price drops back below the
  threshold, which resets the counter (so a long price run can't spam the
  user forever). 404/410 = expired subscription —
  dropped (no retry). Transient failures (429, 5xx, network) are retried up
  to 2× with backoff; if still failing the sub is kept for the next cron run
  and the error surfaced. At-least-once semantics: a timeout/connection-reset
  retry MAY double-deliver if the first request actually landed at FCM
  (web-push carries no collapse key) — acceptable for price alerts, where a
  duplicate beats a miss. Worst-case retry budget ≈ 1.6s per failing sub,
  capped at retryBudgetMs TOTAL across the whole run so a failing push
  service can't blow the serverless function timeout on a large batch.
*/

/* Resolve the price the client would show for (crop, prov): exact live →
   region live → national live → seasonal model estimate. Mirrors the client's
   LiveData.get() fallback chain so a threshold alert fires exactly when the
   on-screen price would have hit it. */
async function currentPriceFor(prices, crop, prov){
  const exact = prices.find(x => x.crop === crop && x.prov === prov);
  if(exact && exact.price > 0) return exact.price;
  let rg = null;
  try{
    const { PROVINCES } = require('./line-webhook.js')._internals;
    const p = PROVINCES.find(x => x.id === prov);
    if(p) rg = p.rg;
  }catch{ /* engine unavailable — skip region/model fallback */ }
  if(rg){
    const region = prices.find(x => x.crop === crop && x.prov === 'rg:' + rg);
    if(region && region.price > 0) return region.price;
  }
  const national = prices.find(x => x.crop === crop && x.prov === '*');
  if(national && national.price > 0) return national.price;
  /* no live data at all → model estimate (matches what the app shows offline) */
  try{
    const { priceAt, CUR_WEEK } = require('./line-webhook.js')._internals;
    const v = priceAt(crop, prov, 'B', CUR_WEEK);
    if(v > 0) return v;
  }catch{ /* keep null */ }
  return null;
}

async function sendPushes(fetchPrices){
  const pub = cleanVapidKey(process.env.VAPID_PUBLIC_KEY), priv = cleanVapidKey(process.env.VAPID_PRIVATE_KEY);
  if(!pub || !priv) return { sent: 0, checked: 0, note: 'VAPID keys not configured' };
  let webpush = _internals.webpush;
  if(!webpush){
    try{ webpush = require('web-push'); }
    catch{ return { sent: 0, checked: 0, note: 'web-push not installed (bun add web-push)' }; }
  }
  webpush.setVapidDetails('mailto:harvest@example.com', pub, priv);

  const sb = _internals.supabaseClient || await getClient();
  let entries = [];
  if(sb){
    const { data, error } = await sb.from('push_subs')
      .select('endpoint,p256dh,auth,crop,province,threshold_price,last_sent_at,re_alert_count,re_alert_interval')
      .not('threshold_price', 'is', null)
      .limit(MAX_SUBS);
    if(!error && data){
      entries = data
        .filter(r => r.threshold_price !== null)
        .map(r => ({
          sub: { endpoint: r.endpoint, p256dh: r.p256dh, auth: r.auth },
          threshold: { p: r.province, c: r.crop, price: Number(r.threshold_price) },
          lastSentAt: r.last_sent_at ? new Date(r.last_sent_at).getTime() : 0,
          reAlertCount: r.re_alert_count == null ? 0 : Number(r.re_alert_count),
          reAlertInterval: r.re_alert_interval === 'weekly' ? 'weekly' : 'daily'
        }));
    }
  }else{
    for(const [endpoint, entry] of memSubs){
      if(entry.threshold) entries.push({ endpoint, ...entry });
    }
  }
  if(!entries.length) return { sent: 0, checked: 0 };

  const prices = await fetchPrices(); // [{crop, prov, price, unit, ...}]
  const retryStart = Date.now(); // run-wide retry budget clock
  let sent = 0, checked = 0;
  const errors = [];
  for(const entry of entries){
    const th = entry.threshold;
    checked++;
    const cur = await currentPriceFor(prices, th.c, th.p);
    const reAlertCount = entry.reAlertCount || 0;
    /* no price data for this crop/prov this run — can't judge crossing, so
       skip WITHOUT touching the re-alert budget: an unavailable price is NOT
       a confirmed drop below the threshold, and resetting on a data outage
       would hand the user a fresh alert budget they didn't earn */
    if(!cur) continue;
    /* price dropped back below the threshold → the above-threshold period
       ended, so reset the re-alert budget: the next crossing starts fresh */
    if(cur < th.price){
      if(reAlertCount > 0){
        if(sb){
          await sb.from('push_subs').update({ re_alert_count: 0 }).eq('endpoint', entry.sub.endpoint);
        }else if(memSubs.has(entry.sub.endpoint)){
          memSubs.get(entry.sub.endpoint).reAlertCount = 0;
        }
      }
      continue;
    }
    /* cap periodic re-alerts: after maxReAlerts alerts in one above-threshold
       period, stop notifying until the price drops and resets the counter */
    if(reAlertCount >= _internals.maxReAlerts) continue;
    /* per-sub re-alert cadence: 'weekly' subs wait a full 7 days between
       re-alerts, everything else keeps the default daily-ish 20h margin
       (settable from the /watch panel → re_alert_interval) */
    const intervalMs = entry.reAlertInterval === 'weekly' ? _internals.weeklyIntervalMs : _internals.minIntervalMs;
    const lastSentAt = entry.lastSentAt || 0;
    if(Date.now() - lastSentAt < intervalMs) continue;
    const reAlert = lastSentAt > 0;
    const payload = JSON.stringify({
      title: 'Harvest Trend · รู้ทันราคา',
      body: th.c + ' (' + th.p + ') ' + (reAlert ? 'ยังอยู่เหนือเกณฑ์' : 'ถึงเป้าหมาย')
        + ' ' + th.price + ' บาท — ตอนนี้ ' + cur + ' บาท'
    });
    /* web-push expects the browser PushSubscription shape ({ endpoint, keys }) —
       our store keeps the keys flat (p256dh/auth), so normalize at send time */
    const sub = { endpoint: entry.sub.endpoint, keys: { p256dh: entry.sub.p256dh, auth: entry.sub.auth } };
    const delays = _internals.retryDelays;
    const budget = _internals.retryBudgetMs;
    let outcome = null; // {sent:true} | {dropped:true} | {err, retries}
    for(let attempt = 0; attempt <= delays.length; attempt++){
      try{
        await webpush.sendNotification(sub, payload);
        outcome = { sent: true };
        break;
      }catch(err){
        if(err && (err.statusCode === 404 || err.statusCode === 410)){
          outcome = { dropped: true }; // expired — drop now, never retry
          break;
        }
        /* skip the backoff once the run-wide retry budget is spent, so a
           failing push service can't exhaust the serverless timeout */
        const budgetLeft = budget - (Date.now() - retryStart);
        if(attempt < delays.length && isTransientError(err) && delays[attempt] <= budgetLeft){
          await sleep(delays[attempt]); // exponential-ish backoff before retry
          continue;
        }
        await captureError(err, { route: 'push', endpoint: String(entry.sub.endpoint || '').slice(0, 64) });
        outcome = { err, retries: attempt }; // non-transient, exhausted, or budget spent
        break;
      }
    }
    if(outcome.dropped){
      if(sb){
        await sb.from('push_subs').delete().eq('endpoint', entry.sub.endpoint);
      }else{
        memSubs.delete(entry.sub.endpoint);
      }
    }else if(outcome.sent){
      sent++;
      /* periodic: keep the threshold, stamp when it last fired so the next
         cron run re-alerts while the price stays above the target, and bump
         the re-alert budget so a long price run can't notify forever */
      if(sb){
        await sb.from('push_subs').update({
          last_sent_at: new Date().toISOString(),
          re_alert_count: reAlertCount + 1
        }).eq('endpoint', entry.sub.endpoint);
      }else if(memSubs.has(entry.sub.endpoint)){
        memSubs.get(entry.sub.endpoint).lastSentAt = Date.now();
        memSubs.get(entry.sub.endpoint).reAlertCount = reAlertCount + 1;
      }
    }else{
      /* surface everything else instead of swallowing it silently */
      const msg = String(outcome.err && outcome.err.message || outcome.err);
      errors.push(msg + (outcome.retries > 0 ? ' (retried ' + outcome.retries + 'x)' : ''));
    }
  }
  return { sent, checked, errors }; // errors: [] on success (push-check passes it through)
}

module.exports.sendPushes = sendPushes;
module.exports._internals = _internals; // memory fallback / debug / test seams
