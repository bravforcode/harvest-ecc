# 2026-08-17 · Harvest Trend (harvest-ecc) — Deep Research: What Systems & Features to Add

**Method:** deep-research skill (Exhaustive level) — 4 parallel subagent research threads (codebase gap analysis, Thai agri-tech landscape, farmer needs + data sources, PWA/LINE/Supabase best practices) + controller verification of key external claims. Read-only; no code changed.

**Evidence rule:** every recommendation below carries evidence (file path, URL, or verified API). Claims marked [VERIFIED] = directly confirmed by controller or cited source; [PARTIAL] = endpoint/source exists but full behavior unconfirmed; [INFERENCE] = reasoned conclusion; [UNVERIFIED] = could not confirm.

---

## 1. Executive Summary

Harvest Trend is a **feature-complete prototype PWA** (8 routes, 4-signal verdict engine, real-price aggregation, LINE bot/login, push alerts, watchlist sync, farmer reports + PDPA consent, th/en i18n, 6 Node test suites). The highest-ROI additions at ~zero budget are:

1. **P0 — Production hardening** (no new features, protects what exists): LINE webhook signature verification, RLS audit + FORCE RLS, Vercel WAF rate limiting (free on Hobby), error monitoring (Sentry free tier), CI via GitHub Actions.
2. **P0/P1 — Real weather data** (TMD API — VERIFIED live, free): replaces the simulated 4th signal with real per-province 7-day forecasts + warnings. This is the single biggest product upgrade: weather is the #1 harvest-timing variable and every competitor (Ricult, Farm One) has it.
3. **P1 — NABC farmgate/market price API** (PARTIAL — endpoint live, needs mapping): extends real-price coverage beyond BOT, adds market-vs-farmgate spread.
4. **P1 — Offline write queue** (Background Sync + IndexedDB): farmer reports silently lost offline today; rural connectivity is the canonical use case.
5. **P1 — Push hygiene**: double opt-in soft prompt, frequency caps, `pushsubscriptionchange`, 410 pruning.
6. **P2 — Product features**: crop-calendar verdicts, buying-points layer on map, pest/disease feed, govt-aid link-outs, elderly accessibility pass.

**Out of scope (evidence-based):** NDVI satellite, AI camera disease diagnosis, ML forecasting, credit scoring — all require infra/ML budget Harvest Trend doesn't have.

---

## 2. Current State (verified inventory)

### 2.1 Routes & features (from `src/App.tsx:56-66`, page files)
| Route | Feature |
|---|---|
| `/` | Hero, province picker, crop chips, verdict card (4 signals), sell calendar, recents |
| `/chart` | 26-week price chart + 4-week forecast |
| `/map` | Leaflet choropleth (offline GeoJSON), farmer-report overlays |
| `/cost` | Production cost / break-even calculator (official data.go.th costs) |
| `/watch` | Watchlist (3-way compare, sparklines), LINE-synced, threshold alerts, push subs panel (new, uncommitted) |
| `/report` | Farmer price report: local-first + Supabase sync, PDPA consent gate |
| `/about` | About / how-it-works / privacy |
| `/line` | LINE bot page, simulated chat demo, QR, LINE Login (PKCE), push toggle |

### 2.2 APIs (`api/` — 8 files)
`prices.js` (BOT + CKAN aggregator, 60s cache), `line-webhook.js` (593L, signature-verified, flex replies, report storage), `line-login.js` (PKCE), `line-verify.js` (HS256), `watch-sync.js` (LINE-sub keyed), `push.js` (VAPID registry + sendPushes), `push-check.js` (cron), `track.js` (analytics beacon). Worker: `workers/ckan-mirror/` (CKAN mirror, **cron paused, KV empty — WAF 403 from both Vercel and Cloudflare egress** [VERIFIED via README]).

### 2.3 Database (6 migrations)
`price_reports` (append-only, RLS insert/select), `push_subs` (per-user RLS — 3 new uncommitted migrations), `watchlists` (server-managed), `analytics_events` (server-write only).

### 2.4 Tests (6 suites, all `node --test`)
prices (BOT parser), line-bot (commands/engine/flex), watch-sync (id_token verify), push (new, uncommitted — retry/backoff/periodic), ui-contract (289 static checks), ckan-mirror. **No component tests, no e2e, no CI.**

---

## 3. Recommended Systems & Features (prioritized)

### P0 — Production hardening (protect what exists; $0)

| # | System | Evidence | Effort |
|---|---|---|---|
| 1 | **LINE webhook signature verification** — verify `x-line-signature` HMAC-SHA256 over raw body before processing | LINE docs [VERIFIED]: developers.line.biz/en/docs/messaging-api/verify-webhook-signature/; LINE may suspend delivery if unresponsive | S |
| 2 | **RLS audit + hardening** — FORCE RLS, `TO authenticated` policies, `security_invoker=true` on views, policy-column indexes, `auth.uid()` wrapped in SELECT | Supabase docs + production guides [VERIFIED]: supabase.com/docs/guides/database/postgres/row-level-security; wonsukchoi.co RLS production patterns | M |
| 3 | **Rate limiting** — Vercel WAF rule (1 free rule + 1M req/mo on Hobby) | vercel.com/changelog/rate-limiting-now-available-on-hobby [VERIFIED] | S (config only) |
| 4 | **Error monitoring** — Sentry free tier (5K errors/mo) or GlitchTip (MIT, Sentry-SDK drop-in). **Avoid Highlight.io — service shut down 2026-02-28** | ossalt.com, glitchtip.com, devtoolpicks.com [VERIFIED] | S |
| 5 | **CI via GitHub Actions** — run existing `node --test` suites + RLS policy tests on PR | launchreadycode.com RLS guide [VERIFIED] | S |

### P0/P1 — Real weather data (biggest product upgrade; $0)

| # | System | Evidence | Effort |
|---|---|---|---|
| 6 | **TMD weather integration** — replace simulated 4th signal (`engine.ts:196-198` `rng01('wx:…')`) with real per-province 7-day forecast + rain probability + warnings | **Controller-verified live**: data.tmd.go.th/api/index1.php lists 17 APIs incl. `WeatherForecast7Days v2` (per-province, 81 entries in one call — no station mapping needed), `WeatherWarningNews v2`, `Weather3HoursByAgro`. **Demo creds `demo/demokey` work now** (controller-verified 101KB response). Production: register (org email required, free mail rejected). Competitors: Ricult (9-mo forecasts), Farm One (4×4m) [VERIFIED] | M |
| 7 | **TMD warning feed** — `WeatherWarningNews v2` → push/LINE alerts for heavy rain/storm in user's province | Same API, demo creds verified live (IssueNo 5/2569, effect 2026-08-17 17:00 → 08-18 06:00) [VERIFIED] | M |

### P1 — Data & reliability

| # | System | Evidence | Effort |
|---|---|---|---|
| 8 | **NABC price API** — weekly farmgate (16 crops, national) + daily market prices (11 crops, per-province/market); adds market-vs-farmgate spread | **Controller-verified live**: `GET /api/weekly-prices/commod?commod=ทุเรียน` → 73.01 THB/kg, 464 records, data 2554→2569. **Implementation traps [VERIFIED]**: param is `commod` (NOT `commodity`); weekly `value` is string (parseFloat), daily `day_price` is number; weekly = national aggregate only (TH00, province params ignored); no OpenAPI spec; Thai URL-encoding + Buddhist year 2569 required; daily taxonomy ≠ weekly taxonomy (two-level mapping); **9/25 crops absent** (sugarcane, mangosteen, tilapia, coffee, onion, shallot, garlic, mango, banana). Free, no key | M |
| 9 | **Offline write queue** — IndexedDB outbox + Background Sync for farmer reports; manual retry fallback (Safari lacks Background Sync) | MDN Offline & Background Operation, sachith.co.uk offline-first guide [VERIFIED] | M |
| 10 | **Push hygiene** — double opt-in soft prompt (5-15% cold → 40-60% post-context), frequency caps + quiet hours, `pushsubscriptionchange` re-sub, 410 pruning, payload ≤3-4KB | 137foundry.com, MDN Push API Best Practices, webkit.org [VERIFIED] | M |
| 11 | **Scheduled data refresh** — Vercel Cron (1×/day on Hobby, ±59min) or Cloudflare Cron on existing Worker; protect endpoint with header check | vercel.com/docs/cron-jobs [VERIFIED] | S-M |
| 12 | **Report moderation / spam protection** — `price_reports` allows anonymous insert, no dedup, no anomaly validation | Codebase audit [VERIFIED] | M |

### P2 — Product features (farmer value)

| # | Feature | Evidence | Effort |
|---|---|---|---|
| 13 | **Crop-calendar verdicts** — planting/harvest windows, seasonal price lows/highs, %harvest per month (OAE OIC, DeePrice show this) | scimath.org, daily-sheet.nabc.go.th [VERIFIED] | M |
| 14 | **Buying-points layer (แหล่งรับซื้อ)** on price map | Agri-Map layer list (opsmoac.go.th), OAE OIC, Ricult "best buyer" behavior [VERIFIED] | M |
| 15 | **Pest/disease outbreak feed** + push/LINE alerts | trsi.ricethailand.go.th/category/751, DOAE flood alerts [VERIFIED] | M |
| 16 | **Govt aid/rights link-outs** (eFarmer/Farmbook) + policy news digest | bangkokbiznews.com Farmbook rights tracking [VERIFIED] | S |
| 17 | **Elderly accessibility pass** — ≥44dp targets, 200% text, high-contrast, Thai TTS fallback (speech.ts: feature-detect voices, degrade gracefully) | W3C WCAG2Mobile, arXiv 2504.12690, readium/speech WebSpeech.md [VERIFIED] | M |
| 18 | **Privacy analytics read path** — query `analytics_events` (written but never read); or Umami (MIT, fits Supabase Postgres). Vercel Web Analytics 50K events/mo already available | Codebase audit + opensource-analytics.com [VERIFIED] | S-M |
| 19 | **PDPA deletion/export flow** — reports are append-only with no delete policy; no "request my data" mechanism | Codebase audit (`20260816000000_init.sql:88`) [VERIFIED] | M |

### Out of scope (evidence-based defer)
NDVI satellite crop health, AI camera disease diagnosis, ML yield/harvest forecasting, credit scoring — all require satellite/ML infra [VERIFIED: Farm One, Ricult use these; not zero-budget].

---

## 4. Free Thai Government Data Sources (verified catalog)

| Source | Data | Access | Status |
|---|---|---|---|
| **TMD API** | 17 APIs: 7-day forecast per province, warnings, agro stations, rainfall | data.tmd.go.th/api/index1.php — free uid/ukey | **VERIFIED live** |
| **NABC API** | Weekly farmgate (16 crops, national) + daily market prices (11 crops, per-province/market) | agriapi.nabc.go.th — **free, no key** | **VERIFIED** (controller direct fetch: durian 73.01 THB/kg live; param is `commod` not `commodity`; weekly `value` is string, daily `day_price` is number; no OpenAPI spec; Thai URL-encoding + Buddhist year 2569 required) |
| **OAE CKAN catalog** | **23 price datasets** (16 weekly farmgate + 7 daily market) | catalog.oae.go.th/api — CKAN API works, JSON resources point to agriapi.nabc.go.th | **VERIFIED** (controller direct fetch: `group_show?id=price` → `package_count: 23`). ⚠️ License = **CC BY-NC** (non-commercial) — verify use-case. No CKAN DataStore (`datastore_active: false`). Earlier "0 datasets" claim was **FALSE** |
| **GISTDA Open Data** | Soil moisture, flood extent, crop areas, PM2.5 | opendata.gistda.or.th — open API | [VERIFIED existence, integration untested] |
| **Agri-Map (MOAC/LDD)** | 22 geospatial layers incl. receiving points | agri-map-online.moac.go.th — web app, no open API | [VERIFIED existence, scrape only] |
| **DIT/MOC prices** | Product price lists, agri price GIS | mwsc.dit.go.th, data.moc.go.th | [VERIFIED existence, format unverified] |
| **Rice Dept TRSI** | Pest outbreak news | trsi.ricethailand.go.th | [VERIFIED existence, scrape/RSS] |

---

## 5. Evidence Quality Assessment

| Finding | Quality | Basis |
|---|---|---|
| TMD API live with 17 endpoints incl. per-province forecast | **HIGH** | Controller direct fetch of data.tmd.go.th/api/index1.php |
| TMD demo creds `demo/demokey` work | **HIGH** | Controller direct fetch: WeatherForecast7Days v2 → 101KB, 81 provinces, live warnings |
| TMD registration requires org email (free mail rejected) | **HIGH** | Subagent fetched registerFrm.php field rules (gmail/yahoo/hotmail/outlook/msn blacklisted) |
| TMD classic API: no documented rate limit; NWP: 60 req/min + 100K datapoints/hr | **HIGH** | Subagent fetched nwpapi getting_start.html (verbatim limits) |
| NABC API live with real data | **HIGH** | Controller direct fetch: `weekly-prices/commod?commod=ทุเรียน` → 73.01 THB/kg, 464 records |
| NABC param is `commod` (not `commodity`); weekly `value` is string, daily `day_price` is number | **HIGH** | Subagent live probes (400 error messages reveal schema) + controller fetch |
| NABC weekly = national aggregate only (TH00); no per-province farmgate | **HIGH** | Subagent tested province/region params — silently ignored; controller fetch confirms TH00 |
| NABC crop coverage: weekly 16/25 (64%), daily 11/25 (44%); 9 crops absent | **HIGH** | Subagent mapped all 25 app crops against verified product-name lists |
| OAE CKAN price group = 23 datasets | **HIGH** | Controller direct fetch: `group_show?id=price` → `package_count: 23` |
| OAE CKAN license = CC BY-NC (non-commercial) | **HIGH** | Subagent package_show: `license_id: Creative Commons Attribution Non-Commercial`, `isopen: false` |
| OAE CKAN price group = 0 datasets | **REFUTED** | Controller + subagent: 23 datasets confirmed; earlier claim was wrong |

---

## 6. Open Questions

1. ~~**NABC API field shape**~~ **RESOLVED** — verified: `commod` param (not `commodity`); weekly farmgate = national aggregate (TH00, no per-province); daily market = per-province + market_name; weekly `value` string vs daily `day_price` number; no OpenAPI spec; Thai URL-encoding + Buddhist year required.
2. ~~**TMD registration**~~ **RESOLVED** — demo creds `demo/demokey` work now for prototyping; production registration requires org email (free mail rejected), org details, purpose, target URL; uid/ukey issuance mechanics not publicly documented (unverified); classic API has no documented rate limit; NWP has 60 req/min + 100K datapoints/hr; ToS requires attribution link to data.tmd.go.th.
3. ~~**OAE CKAN**~~ **RESOLVED** — 23 datasets confirmed (controller-verified `package_count: 23`). "0 datasets" claim refuted. ⚠️ License = CC BY-NC (non-commercial) — must verify intended use before building.
4. **PDPA specifics** — push subscriptions + behavioral telemetry as personal data: Thai-specific guidance unverified; recommend local counsel.
5. **CKAN mirror** — WAF 403 from both Vercel and Cloudflare egress: is there any egress path (different Worker region, proxy, or abandon provincial CKAN and rely on NABC)? Note: NABC API is now the better path — it's the same data the CKAN resources point to, and it's directly reachable.
6. **NABC crop coverage gap** — 9 of 25 app crops have no NABC price data (sugarcane, mangosteen, tilapia, coffee, onion, shallot, garlic, mango, banana): how to fill (BOT sources already cover some; keep model estimates labeled as simulated).
7. **NABC daily/weekly taxonomy mismatch** — daily `product_category` (กุ้งขาว/ไก่/ข้าวหอมมะลิ) ≠ weekly `commod` (กุ้ง/ไก่เนื้อ/ข้าว): two-level mapping table needed.

---

## 7. Recommended Next Steps

1. **Implement P0 hardening** (webhook signature, RLS audit, WAF rate limit, Sentry, CI) — protects existing features, ~1-2 days.
2. **Prototype TMD weather** (use demo creds `demo/demokey` now; register org email for prod; fetch per-province forecast, replace simulated signal with real + labeled fallback) — biggest product win.
3. **Prototype NABC mapping** (fetch weekly prices with `commod` param, map Thai grade names → 25 crops, add market-vs-farmgate spread; note national-only farmgate + 9-crop gap).
4. **Add offline write queue** for reports (Background Sync + IDB outbox + manual retry).
5. **Push hygiene pass** (soft opt-in, caps, 410 pruning, pushsubscriptionchange).
6. **Then P2 product features** (crop calendar, buying points, pest feed, govt link-outs, elderly a11y).

---

## 8. Verification Addendum (2026-08-17, round 2 — 3 parallel verification subagents + controller spot-checks)

This round resolved the open questions from round 1. All claims below were re-verified with direct fetches.

### 8.1 OAE CKAN contradiction — RESOLVED: 23 datasets is CORRECT

- **Controller-verified**: `GET https://catalog.oae.go.th/api/3/action/group_show?id=price` → `"package_count": 23`.
- The round-1 claim "price group = 0 datasets, do-not-build-on-it" is **REFUTED** (likely a fetch/extraction failure in the earlier researcher).
- Catalog is live, server-rendered, machine-readable via CKAN API. 16 weekly farmgate + 7 daily market packages.
- ⚠️ **License = CC BY-NC** (`license_id: "Creative Commons Attribution Non-Commercial"`, `isopen: false`) — commercial use restricted; verify use-case before building.
- ⚠️ No CKAN DataStore (`datastore_active: false` on all resources) — resources point directly to `agriapi.nabc.go.th` endpoints.

### 8.2 NABC API — VERIFIED live, 3 corrections to round-1 claim

- **Controller-verified**: `GET /api/weekly-prices/commod?commod=ทุเรียน&limit=3` → `{"year_th":2569,"month":"07","week":4,"province_code":"TH00","province_name":"ประเทศไทย","product_name":"ทุเรียนหมอนทอง คละ","value":"73.01","unit":"บาท/กก."}` — real durian price, 464 total records, data 2554→2569.
- ✅ Confirmed: free/no key; weekly farmgate + daily market endpoints; `market_name` + `province` fields on daily; Thai grade-specific names.
- ❌ **Correction 1**: param is `commod` (NOT `commodity` — that 400s).
- ❌ **Correction 2**: "with province code" is misleading — weekly rows are always `TH00` (national aggregate); province/region params silently ignored. **No per-province farmgate** in price APIs. Per-province MARKET prices DO exist (daily `province` field).
- ❌ **Correction 3**: `/api/weekly-prices/commod` is not standalone — requires the query param.
- ⚠️ Implementation traps: no OpenAPI spec; weekly `value` string vs daily `day_price` number; Thai URL-encoding; Buddhist year (2569); daily taxonomy ≠ weekly taxonomy (two-level mapping); **9/25 crops absent** (sugarcane, mangosteen, tilapia, coffee, onion, shallot, garlic, mango, banana).
- Coverage: weekly 16/25 (64%), daily 11/25 (44%).

### 8.3 TMD API — VERIFIED, demo creds work now

- **Controller-verified**: `GET /api/WeatherForecast7Days/v2/?uid=demo&ukey=demokey&format=json` → 101KB, 81 provinces (77 + Pattaya/Hua Hin/Ko Samui/Hatyai), per-province 7-day forecast with rain %, temps, wind, Thai+EN descriptions. **No station mapping needed for forecasts.**
- ✅ Demo creds `demo/demokey` work on 3+ endpoints (forecast, warnings, stations). Official example creds `api/api12345` also work.
- ✅ `WeatherWarningNews v2` returns live warnings (IssueNo 5/2569, effect 2026-08-17 17:00 → 08-18 06:00).
- ⚠️ Production registration: org email required (gmail/yahoo/hotmail/outlook/msn rejected), org details, purpose, target URL. uid/ukey issuance mechanics not publicly documented.
- ⚠️ Classic API: no documented rate limit. NWP API: 60 req/min + 100K datapoints/hr (OAuth2 Bearer, not uid/ukey).
- ⚠️ ToS clause 1: attribution link to http://data.tmd.go.th required.

### 8.4 Unverified / flagged

- **CORRECTION (2026-08-17, post-round-2)**: the earlier claim that "subagent note-saving claims are FALSE / Meta/ does not exist" was **itself wrong** — a timing artifact. `Meta/states/` DOES exist and contains BOTH `researcher-agri-data-sources.md` (round 1) and `researcher-tmd-api-verification.md` (round 2) with real content (controller-verified via `dir` + `type`). Lesson: Test-Path checks can race subagent file writes; re-verify before asserting absence.
- OAE main site (www.oae.go.th) is a JS app — no scrapeable price links; catalog is the machine-readable surface.

---

*Report generated 2026-08-17 via deep-research skill (Exhaustive level, 4 parallel subagents + controller verification). Round 2: 3 parallel verification subagents + controller spot-checks. Read-only — no code changed.*