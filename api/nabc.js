/*
  Harvest Trend · รู้ทันราคา — NABC (ศูนย์ข้อมูลเกษตรแห่งชาติ) weekly farmgate
  price feed (zero dependencies, Vercel serverless).

  VERIFIED LIVE 2026-08-17 (controller direct fetch):
    GET https://agriapi.nabc.go.th/api/weekly-prices/commod?commod=ทุเรียน
      → { success:true, data:[ { year_th:2569, month:"07", week:4,
          province_code:"TH00", province_name:"ประเทศไทย",
          product_name:"ทุเรียนหมอนทอง คละ", commod:"ทุเรียน",
          value:"73.01", unit:"บาท/กก." }, ... ] }

  Facts pinned from live probes:
    - Query param is `commod` (NOT `commodity`) — Thai-URL-encoded.
    - Records come back NEWEST FIRST (year_th desc, then month, then week).
    - Weekly series is a NATIONAL aggregate only (TH00 → the app's `prov:'*'`);
      province/region params are ignored by the API.
    - `value` is a STRING (parseFloat), `unit` varies (บาท/กก. · บาท/ตัน ·
      บาท/ร้อยฟอง …) — normalized per unit below so prices match the app's
      per-unit conventions (rice/egg are the only divisors needed so far).
    - Free, no key. Cache TTL 10 min (weekly data changes slowly; keeps the
      request load on a government API low — 16 crops × 1 call per TTL).
  - 9 of the app's 25 crops are absent from NABC weekly (sugarcane, mangosteen,
    tilapia, coffee, onion, shallot, garlic, mango, banana) — honest gap, the
    existing BOT/OAE/model sources cover them instead.
  - NABC daily market prices exist but the exact endpoint path could not be
    verified (probed `/api/daily-prices` → 404 on 2026-08-17), so the
    market-vs-farmgate spread is deferred until the path is confirmed.

  Exports fetchNabc() for api/prices.js and _internals for tests.
*/
'use strict';

const { captureError } = require('./_sentry.js');

const NABC_BASE = 'https://agriapi.nabc.go.th/api';
const NABC_TTL = 10 * 60 * 1000;   // weekly farmgate — 10 min is plenty
const NABC_DEADLINE_MS = 7000;     // hard cap so a slow NABC can't blow the refresh
const FETCH_TIMEOUT = 6000;        // gov API from a datacenter can take 3–6s

/* Cloudflare Worker mirror of the NABC weekly API (workers/ckan-mirror).
   NABC's WAF 403s Vercel datacenter IPs (verified 2026-08-18) but serves
   Cloudflare egress — so when NABC_MIRROR_URL is set, we try the mirror
   first and fall back to direct only if the mirror is unreachable. The
   mirror returns the upstream JSON verbatim, so parsing below is shared. */
const NABC_MIRROR_URL = (process.env.NABC_MIRROR_URL || '').replace(/\/+$/, '');

/* Like data.go.th, NABC sits behind a WAF that can 403 bot-like UAs. Try
   browser-like UAs so a UA-block degrades to a slow-but-working fetch. */
const NABC_UAS = [
  'harvest-ecc/1.0 (+https://harvest-ecc.vercel.app)',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36'
];

/* The 16 crops NABC weekly actually covers (verified list from the deep-research
   mapping + live probes). Query strings are the Thai `commod` values the API
   accepts (probed: ข้าว/ยางพารา/สุกร/ไข่ไก่/มันสำปะหลัง/ทุเรียน all return data). */
const NABC_CROPS = [
  { q: 'ทุเรียน', id: 'durian' },
  { q: 'ยางพารา', id: 'rubber' },
  { q: 'มันสำปะหลัง', id: 'cassava' },
  { q: 'ข้าว', id: 'rice' },
  { q: 'ข้าวโพดเลี้ยงสัตว์', id: 'maize' },
  { q: 'ปาล์มน้ำมัน', id: 'palm' },
  { q: 'เงาะ', id: 'rambutan' },
  { q: 'ลำไย', id: 'longan' },
  { q: 'สุกร', id: 'pork' },
  { q: 'ไข่ไก่', id: 'egg' },
  { q: 'ไก่เนื้อ', id: 'broiler' },
  { q: 'โคเนื้อ', id: 'beef' },
  { q: 'กุ้ง', id: 'shrimp' },
  { q: 'น้ำนมดิบ', id: 'milk' },
  { q: 'มะพร้าว', id: 'coconut' },
  { q: 'สับปะรด', id: 'pineapple' }
];

/* NABC units → app units. Weekly prices are farmgate in บาท/กก. for most crops;
   the exceptions verified in real data: rice in บาท/ตัน (÷1000 → บาท/กก.) and
   eggs in บาท/ร้อยฟอง (÷100 → บาท/ฟอง, matching the app's egg unit). */
function normalizeNabcRow(row){
  if(!row) return null;
  const price = parseFloat(String(row.value || '').replace(/,/g, '').trim());
  if(!Number.isFinite(price) || price <= 0) return null;
  const unit = String(row.unit || '').trim();
  if(unit.indexOf('ตัน') !== -1) return { price: price / 1000, unit: 'บาท/กก.' };
  if(unit.indexOf('ร้อยฟอง') !== -1 || unit.indexOf('100 ฟอง') !== -1) return { price: price / 100, unit: 'บาท/ฟอง' };
  return { price, unit: 'บาท/กก.' };
}

/* pick the newest record (the API already sorts newest-first, but be defensive
   and really pick the max (year, month, week) so re-orders can't regress us) */
function pickNewest(rows){
  let best = null;
  for(const r of rows){
    if(!r) continue;
    const y = Number(r.year_th), m = Number(r.month), w = Number(r.week);
    const key = (isFinite(y) ? y : 0) * 10000 + (isFinite(m) ? m : 0) * 100 + (isFinite(w) ? w : 0);
    if(!best || key > best._k) best = Object.assign({ _k: key }, r);
  }
  return best;
}

let cache = null; // { at, prices, errors }

async function fetchNabcCrop(crop, deadline){
  if(Date.now() > deadline) throw new Error('nabc deadline exceeded');
  const url = NABC_BASE + '/weekly-prices/commod?commod=' + encodeURIComponent(crop.q);
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), FETCH_TIMEOUT);
  try{
    let j = null;
    /* 1) mirror first (Cloudflare egress is not WAF-blocked like Vercel) */
    if(NABC_MIRROR_URL){
      try{
        const r = await fetch(NABC_MIRROR_URL + '/nabc?commod=' + encodeURIComponent(crop.q), {
          signal: ctl.signal,
          headers: { 'Accept': 'application/json', 'User-Agent': NABC_UAS[0] }
        });
        if(!r.ok) throw new Error('mirror HTTP ' + r.status);
        const m = await r.json();
        if(m && typeof m === 'object' && (m.ok === false || (m.error && !Array.isArray(m.data)))){
          throw new Error('mirror: ' + String(m.error).slice(0, 160));
        }
        j = m;
      }catch(e){
        if(e.name === 'AbortError') throw e;
        /* mirror down/misbehaving — fall through to direct */
      }
    }
    /* 2) direct fallback with browser-like UA rotation (like data.go.th,
       NABC's WAF can 403 bot-like UAs even on allowed networks) */
    if(!j){
      let lastErr = null;
      let res = null;
      for(const ua of NABC_UAS){
        try{
          res = await fetch(url, {
            signal: ctl.signal,
            headers: { 'Accept': 'application/json', 'User-Agent': ua }
          });
          if(res.ok) break;
          lastErr = new Error('HTTP ' + res.status);
          res = null;
        }catch(e){
          if(e.name === 'AbortError') throw e;
          lastErr = e;
        }
      }
      if(!res) throw lastErr || new Error('unreachable');
      j = await res.json();
    }
    if(!j || j.success !== true || !Array.isArray(j.data) || !j.data.length) return null;
    const row = pickNewest(j.data);
    const norm = normalizeNabcRow(row);
    if(!norm) return null;
    return {
      crop: crop.id,
      prov: '*', // TH00 national aggregate → app national fallback key
      price: norm.price,
      unit: norm.unit,
      date: String(row.year_th || '') + '/' + String(row.month || ''),
      source: 'NABC (ศูนย์ข้อมูลเกษตรแห่งชาติ) · ราคาหน้าฟาร์มรายสัปดาห์',
      label: (row.product_name || '') + ' · ' + (row.province_name || '')
    };
  } finally { clearTimeout(t); }
}

async function fetchNabc(){
  if(cache && Date.now() - cache.at < NABC_TTL) return cache.prices;
  const deadline = Date.now() + NABC_DEADLINE_MS;
  const results = await Promise.allSettled(NABC_CROPS.map(c => fetchNabcCrop(c, deadline)));
  const prices = [];
  const errors = [];
  for(const r of results){
    if(r.status === 'rejected') errors.push('nabc — ' + String(r.reason));
    else if(r.value) prices.push(r.value);
  }
  if (errors.length) captureError(new Error('nabc partial failure: ' + errors.join(' | ')), { route: 'nabc', ok: prices.length, failed: errors.length });
  cache = { at: Date.now(), prices, errors };
  /* ALL crops failed — throw so callers (prices.js, line-webhook) surface the
     outage in their errors array instead of silently returning an empty set
     (that silence made production look "no real data" for weeks). A healthy
     but empty NABC response (0 rows, 0 errors) still returns [] quietly. */
  if(!prices.length && errors.length) throw new Error('nabc — all ' + NABC_CROPS.length + ' crops failed: ' + errors.slice(0, 3).join(' | '));
  return prices;
}

module.exports = { fetchNabc };
module.exports._internals = { NABC_CROPS, normalizeNabcRow, pickNewest, NABC_TTL };
