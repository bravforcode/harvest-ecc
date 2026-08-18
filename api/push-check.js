/*
  Harvest Trend · รู้ทันราคา — Vercel cron entry for web push alerts (daily).

  GET /api/push-check — guarded to Vercel cron traffic only (user-agent
  'vercel-cron/1.0' or the x-vercel-cron header; plain curl hits get 403).

  Alerts are PERIODIC: subscriptions live in Supabase `push_subs` (written by
  POST /api/push via service-role — shared across serverless instances, so a
  cron invocation sees every sub regardless of which instance it lands on).
  While a price stays above a sub's threshold, sendPushes re-alerts at most
  once per its per-sub re_alert_interval (daily: 20h margin — the cron runs
  daily; weekly: 7 days minus a 4h jitter margin) and stops entirely once re_alert_count
  reaches maxReAlerts (3) per above-threshold period, resetting when the price
  drops back below the threshold. Memory-only fallback (no Supabase env)
  keeps the old per-instance limitation.
*/
'use strict';
const { fetchPrices } = require('./prices.js');
const { sendPushes } = require('./push.js');

module.exports = async function handler(req, res){
  if(req.method !== 'GET' && req.method !== 'HEAD'){
    return res.status(405).json({ error: 'method not allowed' });
  }
  /* Vercel cron calls set user-agent 'vercel-cron/1.0' (and the
     x-vercel-cron header) — accept either, reject everything else */
  const ua = req.headers['user-agent'] || '';
  if(ua !== 'vercel-cron/1.0' && !req.headers['x-vercel-cron']){
    return res.status(403).json({ ok: false, error: 'forbidden' });
  }
  if(!process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_PUBLIC_KEY){
    return res.status(501).json({ ok: false, reason: 'not_configured' });
  }
  try{
    const r = await sendPushes(fetchPrices);
    return res.status(200).json({ ok: true, sent: r.sent, checked: r.checked, errors: r.errors || [], note: r.note || null });
  }catch(e){
    return res.status(502).json({ ok: false, error: e && e.message || String(e) });
  }
};
