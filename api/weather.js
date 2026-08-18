/*
  Harvest Trend · รู้ทันราคา — TMD (กรมอุตุนิยมวิทยา) 7-day weather proxy
  (zero dependencies, Vercel serverless).

  VERIFIED LIVE 2026-08-17 (controller direct fetch):
    GET https://data.tmd.go.th/api/WeatherForecast7Days/v2/?uid=demo&ukey=demokey&format=json
      → { Provinces: { Province: [ { ProvinceNameThai:"เชียงราย",
            SevenDaysForecast: { ForecastDate[7], MaximumTemperature[7],
            MinimumTemperature[7], WindDirection[7], WindSpeed[7],
            PercentRainCover[7], DescriptionThai[7], DescriptionEnglish[7],
            TemperatureThai[7], TemperatureEnglish[7] } }, ... 81 total ] } }

  Facts pinned from live probes:
    - Demo creds `demo` / `demokey` (lowercase k!) WORK — used as the default
      so the feature is live out of the box; set TMD_UID/TMD_KEY to real
      credentials for production (registration requires an org email).
    - 81 provinces in ONE call — no per-station mapping needed.
    - ForecastDate is DD/MM/YYYY, sorted NEWEST first (index 0 = most recent
      7-day slot). All parallel arrays share the same index.
    - PercentRainCover is a string "0".."100"; DescriptionThai carries the
      Thai weather text (e.g. "ฝนฟ้าคะนอง", "มีเมฆบางส่วน").

  GET /api/weather?prov=<provinceId> → { ok, prov, wxSt, rainPct, descTh,
  tempMax, tempMin, date, updated, source } where wxSt ∈ wet|normal|dry is
  derived from the 7-day rain probability (≥60 wet · ≤25 dry · else normal)
  so it maps 1:1 onto the app's simulated 4th signal (engine.ts wxSt).

  Caching: whole 81-province snapshot cached 30 min (forecasts change daily;
  keeps government API load to ~48 calls/day).
*/
'use strict';

const { captureError } = require('./_sentry.js');

const TMD_URL = 'https://data.tmd.go.th/api/WeatherForecast7Days/v2/';
const TMD_TTL = 30 * 60 * 1000;
const FETCH_TIMEOUT = 20 * 1000;

/* demo creds are the verified-working default; real creds override via env */
function creds(){
  return {
    uid: process.env.TMD_UID || 'demo',
    ukey: process.env.TMD_KEY || 'demokey'
  };
}

let cache = null; // { at, byProv, updated }

/* Thai province name → app province id (mirror of src/lib/data.ts PROVINCES,
   kept in sync with api/line-webhook.js). Reused from line-webhook so there's
   a single source of truth for the 77-province list. */
function provinceNameToId(){
  try{
    const { PROVINCES } = require('./line-webhook.js')._internals;
    const map = {};
    for(const p of PROVINCES) map[p.th] = p.id;
    return map;
  }catch{ return {}; }
}

/* derive the app's 4th-signal weather state from rain probability */
function wxFromRain(pct){
  return pct >= 60 ? 'wet' : pct <= 25 ? 'dry' : 'normal';
}

/* pick today's forecast row: match ForecastDate == today, else the newest
   (index 0). Returns { date, rainPct, descTh, descEn, tMax, tMin } or null. */
function todayForecast(f){
  if(!f || !Array.isArray(f.ForecastDate) || !f.ForecastDate.length) return null;
  const n = f.ForecastDate.length;
  const today = new Date();
  const pad = x => String(x).padStart(2, '0');
  const todayStr = pad(today.getDate()) + '/' + pad(today.getMonth() + 1) + '/' + today.getFullYear();
  let idx = f.ForecastDate.indexOf(todayStr);
  if(idx < 0) idx = 0; // fall back to the newest available slot
  const num = (arr) => {
    const v = arr && arr[idx];
    const nv = parseFloat(String(v));
    return Number.isFinite(nv) ? nv : null;
  };
  return {
    date: String(f.ForecastDate[idx] || ''),
    rainPct: num(f.PercentRainCover),
    descTh: String((f.DescriptionThai && f.DescriptionThai[idx]) || ''),
    descEn: String((f.DescriptionEnglish && f.DescriptionEnglish[idx]) || ''),
    tMax: num(f.MaximumTemperature),
    tMin: num(f.MinimumTemperature)
  };
}

/* parse the whole TMD snapshot into { provId: weatherRow } */
function parseTmd(json){
  const provs = json && json.Provinces && Array.isArray(json.Provinces.Province)
    ? json.Provinces.Province
    : [];
  const map = {};
  for(const p of provs){
    const name = String(p && p.ProvinceNameThai || '').trim();
    if(!name) continue;
    const f = todayForecast(p && p.SevenDaysForecast);
    if(!f) continue;
    map[name] = f;
  }
  return map;
}

async function loadSnapshot(){
  const { uid, ukey } = creds();
  const url = TMD_URL + '?uid=' + encodeURIComponent(uid) + '&ukey=' + encodeURIComponent(ukey) + '&format=json';
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), FETCH_TIMEOUT);
  try{
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Accept': 'application/json' } });
    if(!r.ok) throw new Error('HTTP ' + r.status);
    const json = await r.json();
    const byProv = parseTmd(json);
    cache = { at: Date.now(), byProv, updated: new Date().toISOString() };
    return cache;
  } finally { clearTimeout(t); }
}

async function snapshot(){
  if(cache && Date.now() - cache.at < TMD_TTL) return cache;
  try{
    return await loadSnapshot();
  }catch(e){
    if(cache) return cache; // stale-while-refreshing (forecast degrades gracefully)
    throw e;
  }
}

module.exports = async function handler(req, res){
  if(req.method !== 'GET' && req.method !== 'HEAD'){
    return res.status(405).json({ error: 'method not allowed' });
  }
  const u = new URL(req.url, 'http://x');
  const prov = (u.searchParams.get('prov') || '').trim();
  if(!prov){
    return res.status(400).json({ ok: false, error: 'prov required' });
  }
  try{
    const snap = await snapshot();
    /* app prov id → Thai name → TMD forecast row. Both maps derive from the
       same 77-province list, so a single lookup chain is enough — no separate
       contains-match fallback needed (the sets are identical). */
    const nameToId = provinceNameToId();
    const thaiName = Object.keys(nameToId).find(k => nameToId[k] === prov) || null;
    const row = thaiName ? snap.byProv[thaiName] : null;
    if(!row) return res.status(404).json({ ok: false, error: 'no forecast for ' + prov });
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).json({
      ok: true, prov, wxSt: wxFromRain(row.rainPct), rainPct: row.rainPct,
      descTh: row.descTh, tempMax: row.tMax, tempMin: row.tMin,
      date: row.date, updated: snap.updated, source: 'กรมอุตุนิยมวิทยา (TMD)'
    });
  }catch(e){
    await captureError(e, { route: 'weather', prov });
    return res.status(502).json({ ok: false, error: e && e.message || String(e) });
  }
};

module.exports._internals = {
  parseTmd, todayForecast, wxFromRain, provinceNameToId, TMD_TTL
};
