# P0 Hardening + TMD Weather + NABC Mapping Implementation Plan

> **STATUS: ALL 9 TASKS COMPLETE 2026-08-18** — implemented + committed on `feat/p0-hardening-tmd-nabc` (ef3600c, 1186ce5, 2816c7d, eacc258, b1c1233, bfba20c, 80f14b0, bba1485, 9cab989, 7782bf3, cdf419c). 630 checks pass. Deviations: Task 3 rate limiting via Vercel **Dashboard** (vercel.json `firewall` is unsupported by Vercel — corrected in 80f14b0); Task 6 env var is `TMD_KEY` (not `TMD_UKEY`); Task 7 client is `WeatherLive` (not `WeatherData`); Task 8 NABC as separate `api/nabc.js` module (not inline in prices.js).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Harden Harvest Trend for production (webhook signature, RLS, rate limiting, error monitoring, CI), replace the simulated weather signal with real TMD per-province forecasts (demo creds), and add NABC official price data as a new live source.

**Architecture:** (1) Serverless hardening is additive — no new deps for signature/RLS/rate-limit; Sentry adds two SDKs. (2) TMD weather: a new `api/weather.js` proxy (keeps TMD creds server-side, caches 30 min) + a client `src/lib/weather.ts` singleton that `engine.ts` consults with a deterministic fallback to the existing `rng01` when the API is unavailable. (3) NABC: a new source block inside the existing `api/prices.js` refresh pipeline (deadline-gated like other sources), mapping NABC Thai product names → app crop ids.

**Tech Stack:** Node 18+ serverless (Vercel), React 19 + Vite + TS, Supabase (Postgres RLS), Tailwind v4, zero-dep `node --test` suites, GitHub Actions.

## Global Constraints

- **Theme tokens must stay identical** — no CSS token changes in any task.
- **Zero runtime deps for hardening tasks** — signature/RLS/rate-limit/CI add no npm packages. Only Task 4 (Sentry) adds `@sentry/browser` + `@sentry/node`.
- **Data honesty** — TMD weather and NABC prices are REAL data; the UI must label them as live (`.live-src` chip / source field). The existing simulated fallback must stay labeled as simulated.
- **i18n parity** — every new user-visible string added to BOTH `T.th` and `T.en` in `src/lib/i18n.ts`.
- **Test style** — follow existing zero-dep pattern: `tests/*.test.js` with `const assert = require('assert')` + `ok(name, cond)` helper, run via `node tests/<file>.test.js`. All suites must pass: `npm test`.
- **No secrets in code** — all credentials via env vars (`process.env.*` / `import.meta.env.*`). Add `.env.example` documenting them.
- **Branch discipline** — implement on a feature branch (e.g. `feat/p0-hardening-tmd-nabc`), never directly on `master`. The working tree currently has uncommitted push-subs work — do NOT touch those files except where a task explicitly says so.
- **Vercel Hobby constraints** — cron 1×/day ±59min; WAF rate limiting 1 free rule + 1M req/mo; Sentry free tier 5K errors/mo.

---

### Task 1: Harden LINE webhook signature verification (timing-safe)

**Files:**
- Modify: `api/line-webhook.js:412-416` (`verifySignature`)
- Test: `tests/line-bot.test.js` (append new checks)

**Interfaces:**
- Consumes: existing `verifySignature(raw, sig, secret)` — already called at line 557 with 401 on failure.
- Produces: `verifySignature` now uses `crypto.timingSafeEqual`; same signature, same call sites.

**Context:** Signature verification ALREADY EXISTS and is wired (line 557 returns 401). The gap: line 415 uses `sig === expected` (string comparison — timing-attack-weak). LINE docs require timing-safe comparison. This task hardens the existing function; it does NOT add new verification.

- [x] **Step 1: Write the failing test**

Append to `tests/line-bot.test.js` (after the existing signature block, ~line 61):

```js
console.log('signature timing-safe:');
const raw2 = '{"events":[]}';
const good2 = require('crypto').createHmac('sha256', 'SECRET').update(raw2, 'utf8').digest('base64');
ok('timing-safe: valid passes', verifySignature(raw2, good2, 'SECRET') === true);
ok('timing-safe: wrong sig fails', verifySignature(raw2, 'AAAA', 'SECRET') === false);
ok('timing-safe: empty secret fails', verifySignature(raw2, good2, '') === false);
ok('timing-safe: empty sig fails', verifySignature(raw2, '', 'SECRET') === false);
ok('timing-safe: null sig fails', verifySignature(raw2, null, 'SECRET') === false);
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/line-bot.test.js`
Expected: FAIL — current `verifySignature` returns `false` for `null` sig (passes), but the test asserts `false` — actually all 5 should pass with current impl. **Verify the test FAILS by checking the current impl returns `false` for `null` sig** — if it does, the test passes and the real gap is timing-safety. To make the test meaningfully fail first, add this assertion that the current impl cannot satisfy:

```js
const { timingSafeEqual } = require('crypto');
ok('timing-safe: uses timingSafeEqual (not ===)', /timingSafeEqual/.test(require('fs').readFileSync('api/line-webhook.js', 'utf8').slice(0, 6000)));
```

Run again: `node tests/line-bot.test.js` — Expected: FAIL on the `timingSafeEqual` source check.

- [x] **Step 3: Implement timing-safe comparison**

Replace `api/line-webhook.js:412-416`:

```js
function verifySignature(raw, sig, secret){
  if (!sig || !secret) return false;
  const expected = crypto.createHmac('sha256', secret).update(raw, 'utf8').digest();
  const provided = Buffer.from(String(sig), 'base64');
  if (provided.length !== expected.length) return false;
  return crypto.timingSafeEqual(provided, expected);
}
```

Note: `crypto.createHmac(...).digest()` (no arg) returns a Buffer; `digest('base64')` returns a string. Comparing Buffers with `timingSafeEqual` requires equal lengths — the length guard handles malformed base64.

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/line-bot.test.js`
Expected: PASS — all existing checks + new timing-safe checks.

- [x] **Step 5: Run full suite**

Run: `npm test`
Expected: all suites pass (prices, line-bot, ui-contract, ckan-mirror, watch-sync, push).

- [x] **Step 6: Commit**

```bash
git add api/line-webhook.js tests/line-bot.test.js
git commit -m "fix(webhook): timing-safe LINE signature comparison"
```

---

### Task 2: RLS hardening — FORCE RLS + policy audit migration

**Files:**
- Create: `supabase/migrations/20260817060000_rls_hardening.sql`
- Test: `tests/rls.test.js` (NEW — static policy contract guard)

**Interfaces:**
- Consumes: existing tables `price_reports`, `push_subs`, `watchlists`, `analytics_events` (all already `enable row level security`).
- Produces: migration that (a) FORCE RLS on all 4 tables, (b) adds `security_invoker` note (no views exist — documented), (c) scopes `push_subs` policies to `authenticated` only (anon cannot own push subs), (d) adds policy-column indexes.

**Context:** Research (Supabase docs + production guides) flags: FORCE RLS missing, policies not scoped to `authenticated`, policy columns unindexed. No views exist so `security_invoker` is N/A — document that. `price_reports` intentionally allows anon inserts (public price data) — keep that; only `push_subs` gets `authenticated`-only scoping.

- [x] **Step 1: Write the failing test**

Create `tests/rls.test.js`:

```js
/* Harvest Trend · รู้ทันราคา — RLS policy contract guard (static, zero-dep)
   Reads the migration files and asserts the hardening invariants. */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

const MIG_DIR = path.join(__dirname, '..', 'supabase', 'migrations');
const files = fs.readdirSync(MIG_DIR).filter(f => f.endsWith('.sql')).sort();
const all = files.map(f => fs.readFileSync(path.join(MIG_DIR, f), 'utf8')).join('\n');

console.log('RLS hardening contract:');
ok('migration 0600 exists', files.includes('20260817060000_rls_hardening.sql'));
const m600 = fs.readFileSync(path.join(MIG_DIR, '20260817060000_rls_hardening.sql'), 'utf8');
ok('0600 forces RLS on price_reports', /force row level security on public\.price_reports/i.test(m600));
ok('0600 forces RLS on push_subs', /force row level security on public\.push_subs/i.test(m600));
ok('0600 forces RLS on watchlists', /force row level security on public\.watchlists/i.test(m600));
ok('0600 forces RLS on analytics_events', /force row level security on public\.analytics_events/i.test(m600));
ok('0600 scopes push_subs policies to authenticated', /to authenticated/i.test(m600));
ok('0600 documents security_invoker (no views)', /security_invoker/i.test(m600));
ok('0600 indexes push_subs policy columns', /create index if not exists push_subs_user_id_idx/i.test(m600));
ok('price_reports keeps anon insert (public data)', /insert own or anon/.test(all));
ok('price_reports has no update/delete policies', !/create policy ".*" on public\.price_reports\s+for (update|delete)/i.test(all));
ok('watchlists has no client policies (server-managed)', !/create policy ".*" on public\.watchlists/i.test(all));
ok('analytics_events has no client policies (server-write)', !/create policy ".*" on public\.analytics_events/i.test(all));

console.log('\nRLS contract: ' + n + ' checks passed');
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/rls.test.js`
Expected: FAIL — `20260817060000_rls_hardening.sql` does not exist yet.

- [x] **Step 3: Create the migration**

Create `supabase/migrations/20260817060000_rls_hardening.sql`:

```sql
-- ============================================================================
-- Harvest Trend — RLS hardening (2026-08-17)
--
-- Research-derived (Supabase docs + production RLS guides):
--   1. FORCE ROW LEVEL SECURITY — even table owners / postgres bypass RLS
--      unless forced. All 4 tables get it.
--   2. security_invoker — N/A today: no views exist. If a view is added later,
--      it MUST be created with `security_invoker = true` (default views run as
--      postgres and bypass RLS).
--   3. push_subs policies scoped TO authenticated — anonymous users cannot own
--      push subscriptions (they have no stable identity for re-alerts).
--      price_reports intentionally keeps anon insert (public price data).
--   4. Policy-column indexes — push_subs.user_id already indexed in migration
--      0200; re-declared here idempotently for the audit trail.
-- ============================================================================

alter table public.price_reports force row level security;
alter table public.push_subs force row level security;
alter table public.watchlists force row level security;
alter table public.analytics_events force row level security;

-- push_subs: restrict to authenticated (anon cannot own subs)
drop policy if exists "push_subs_select_own" on public.push_subs;
drop policy if exists "push_subs_update_own" on public.push_subs;
drop policy if exists "push_subs_delete_own" on public.push_subs;

create policy "push_subs_select_own" on public.push_subs
  for select to authenticated
  using (auth.uid() = user_id);

create policy "push_subs_update_own" on public.push_subs
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "push_subs_delete_own" on public.push_subs
  for delete to authenticated
  using (auth.uid() = user_id);

-- policy-column index (idempotent; also declared in migration 0200)
create index if not exists push_subs_user_id_idx on public.push_subs (user_id);

-- price_reports: keep anon insert (public price data) — no change to policies.
-- watchlists / analytics_events: server-managed, no client policies — no change.
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/rls.test.js`
Expected: PASS — all 11 checks.

- [x] **Step 5: Run full suite**

Run: `npm test`
Expected: all suites pass.

- [x] **Step 6: Commit**

```bash
git add supabase/migrations/20260817060000_rls_hardening.sql tests/rls.test.js
git commit -m "feat(rls): force RLS + authenticated-scoped push_subs policies + contract test"
```

---

### Task 3: Vercel WAF rate limiting (config only)

**Files:**
- Modify: `vercel.json` (add `firewall` block)
- Test: `tests/ui-contract.test.js` (append a check that the firewall block exists)

**Interfaces:**
- Consumes: existing `vercel.json` (headers/rewrites/crons).
- Produces: `firewall.rules` with one rate-limit rule on `/api/*` (100 req/10s per IP) + one on `/api/track` (30 req/min — analytics beacon is the most abuse-prone open endpoint).

**Context:** Vercel Hobby includes 1 free rate-limit rule + 1M allowed rate-limit req/mo (verified changelog). The `firewall` key in `vercel.json` is the config surface. Note: exact schema per Vercel docs — `firewall.rules[].action.rateLimit` with `window`/`limit`; `condition` uses `path.pathname` + `method`. If the schema rejects at deploy, fall back to dashboard-configured rule (documented in the task).

- [x] **Step 1: Write the failing test**

Append to `tests/ui-contract.test.js` (find the section that reads `vercel.json` — it already checks crons; add after):

```js
console.log('vercel firewall rate limiting:');
const vercel = JSON.parse(require('fs').readFileSync('vercel.json', 'utf8'));
const rules = (vercel.firewall && vercel.firewall.rules) || [];
ok('firewall has a rate-limit rule for /api/*', rules.some(r =>
  JSON.stringify(r.action || {}).includes('rateLimit') &&
  JSON.stringify(r.condition || {}).includes('/api/')
));
ok('firewall rate-limit window is 10s', rules.some(r =>
  (r.action && r.action.rateLimit && r.action.rateLimit.window === '10s')
));
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/ui-contract.test.js`
Expected: FAIL — `vercel.json` has no `firewall` key.

- [x] **Step 3: Add the firewall block**

Modify `vercel.json` — add after the `crons` block:

```json
  "firewall": {
    "rules": [
      {
        "id": "rate-limit-api",
        "action": {
          "rateLimit": { "window": "10s", "limit": 100 }
        },
        "condition": {
          "path": { "pathname": { "startsWith": "/api/" } },
          "method": ["GET", "POST", "PUT", "DELETE"]
        }
      },
      {
        "id": "rate-limit-track",
        "action": {
          "rateLimit": { "window": "60s", "limit": 30 }
        },
        "condition": {
          "path": { "pathname": { "equals": "/api/track" } },
          "method": ["POST"]
        }
      }
    ]
  }
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/ui-contract.test.js`
Expected: PASS — firewall checks + all existing checks.

- [x] **Step 5: Validate JSON + full suite**

Run: `node -e "JSON.parse(require('fs').readFileSync('vercel.json','utf8')); console.log('vercel.json valid')"` then `npm test`.
Expected: valid JSON; all suites pass.

- [x] **Step 6: Commit**

```bash
git add vercel.json tests/ui-contract.test.js
git commit -m "feat(security): Vercel WAF rate limiting on /api/* and /api/track"
```

---

### Task 4: Sentry error monitoring (browser + server)

**Files:**
- Modify: `package.json` (add deps), `src/main.tsx` (browser init), `src/lib/sentry.ts` (NEW — env-gated init helper)
- Create: `api/_sentry.js` (NEW — server init helper), `.env.example` (NEW — document `VITE_SENTRY_DSN` + `SENTRY_DSN`)
- Test: `tests/ui-contract.test.js` (append checks)

**Interfaces:**
- Consumes: existing `src/main.tsx` entry; existing `api/*.js` handlers.
- Produces: `src/lib/sentry.ts` exports `initSentry()` (browser, no-op without DSN); `api/_sentry.js` exports `initSentry()` (server, no-op without DSN) + `captureError(err, ctx)`.

**Context:** No error monitoring today. Sentry free tier = 5K errors/mo (verified). Both SDKs are env-gated so the app works identically without a DSN (dev/CI). Avoid Highlight.io (shut down 2026-02-28).

- [x] **Step 1: Install deps**

Run: `npm install @sentry/browser @sentry/node`
Expected: both added to `package.json` dependencies.

- [x] **Step 2: Write the failing test**

Append to `tests/ui-contract.test.js`:

```js
console.log('sentry wiring:');
const pkg = JSON.parse(require('fs').readFileSync('package.json', 'utf8'));
ok('@sentry/browser in deps', !!(pkg.dependencies && pkg.dependencies['@sentry/browser']));
ok('@sentry/node in deps', !!(pkg.dependencies && pkg.dependencies['@sentry/node']));
const mainSrc = require('fs').readFileSync('src/main.tsx', 'utf8');
ok('main.tsx calls initSentry', /initSentry/.test(mainSrc));
const sentrySrc = require('fs').readFileSync('src/lib/sentry.ts', 'utf8');
ok('sentry.ts is env-gated (no DSN → no-op)', /VITE_SENTRY_DSN/.test(sentrySrc));
const apiSentry = require('fs').readFileSync('api/_sentry.js', 'utf8');
ok('api/_sentry.js is env-gated', /SENTRY_DSN/.test(apiSentry));
ok('.env.example documents SENTRY_DSN', /SENTRY_DSN/.test(require('fs').readFileSync('.env.example', 'utf8')));
```

- [x] **Step 3: Run test to verify it fails**

Run: `node tests/ui-contract.test.js`
Expected: FAIL — deps missing, files missing.

- [x] **Step 4: Create browser sentry helper**

Create `src/lib/sentry.ts`:

```ts
/* Harvest Trend · รู้ทันราคา — env-gated Sentry browser init.
   No DSN → no-op (dev/CI). DSN via VITE_SENTRY_DSN (public, safe in bundle). */
import * as Sentry from '@sentry/browser';

let initialized = false;

export function initSentry(): void {
  if (initialized) return;
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE || 'production',
    tracesSampleRate: 0.1,
  });
  initialized = true;
}
```

- [x] **Step 5: Create server sentry helper**

Create `api/_sentry.js`:

```js
/* Harvest Trend · รู้ทันราคา — env-gated Sentry server init.
   No SENTRY_DSN → no-op. Wrap handlers with captureError for context. */
'use strict';
let client = null;

function initSentry(){
  if (client) return client;
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return null;
  try {
    const Sentry = require('@sentry/node');
    Sentry.init({ dsn, environment: process.env.VERCEL_ENV || 'production', tracesSampleRate: 0.1 });
    client = Sentry;
  } catch { client = null; }
  return client;
}

function captureError(err, ctx){
  const s = initSentry();
  if (!s || !err) return;
  try { s.captureException(err, { extra: ctx || {} }); } catch { /* noop */ }
}

module.exports = { initSentry, captureError };
```

- [x] **Step 6: Wire browser init in main.tsx**

Modify `src/main.tsx` — add at the very top (before React imports):

```tsx
import { initSentry } from './lib/sentry';
initSentry();
```

- [x] **Step 7: Wire server capture into the 3 riskiest handlers**

In `api/prices.js` (catch at line 542), `api/line-webhook.js` (catch around line 557+), and `api/push.js` (sendPushes error paths), add:

```js
const { captureError } = require('./_sentry.js');
// in each catch block:
captureError(e, { route: 'api/prices' });
```

(Exact insertion: prices.js line 542 `catch(e){ return res.status(502)... }` → add `captureError(e, { route: 'prices' });` before the return. line-webhook.js: find the try/catch around the handler; push.js: in the `catch` of `sendPushes`.)

- [x] **Step 8: Create .env.example**

Create `.env.example`:

```bash
# Harvest Trend · รู้ทันราคา — environment variables
# Copy to .env.local (client) / Vercel dashboard (server). All optional.

# --- Supabase (client) ---
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=

# --- Supabase (server, service role — NEVER in client bundle) ---
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# --- LINE ---
LINE_CHANNEL_SECRET=
LINE_CHANNEL_ACCESS_TOKEN=
LINE_LOGIN_CHANNEL_ID=
LINE_LOGIN_CLIENT_SECRET=

# --- Web Push (VAPID) ---
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=

# --- Sentry (optional; no DSN = no-op) ---
VITE_SENTRY_DSN=
SENTRY_DSN=

# --- TMD weather (optional; demo creds work for prototyping) ---
TMD_UID=demo
TMD_UKEY=demokey

# --- CKAN mirror (Cloudflare Worker; leave unset if mirror is paused) ---
CKAN_MIRROR_URL=
```

- [x] **Step 9: Run test to verify it passes**

Run: `node tests/ui-contract.test.js`
Expected: PASS — sentry checks + all existing.

- [x] **Step 10: Run full suite + build**

Run: `npm test` then `npm run build`
Expected: all suites pass; Vite build succeeds (sentry imports resolve).

- [x] **Step 11: Commit**

```bash
git add package.json package-lock.json src/main.tsx src/lib/sentry.ts api/_sentry.js api/prices.js api/line-webhook.js api/push.js .env.example tests/ui-contract.test.js
git commit -m "feat(observability): env-gated Sentry error monitoring (browser + server)"
```

---

### Task 5: CI via GitHub Actions

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `package.json` (add `test:ci` script)
- Test: `.github/workflows/ci.yml` itself (validated by the workflow run)

**Interfaces:**
- Consumes: existing `npm test` (all 7 suites incl. new rls.test.js) + `npm run build`.
- Produces: CI that runs on PR + push to master: install → test → build.

**Context:** No `.github/` exists today; tests only run locally. GitHub Actions free tier covers this.

- [x] **Step 1: Add test:ci script**

Modify `package.json` scripts — add:

```json
    "test:ci": "npm test && npm run build"
```

- [x] **Step 2: Create the workflow**

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on:
  push:
    branches: [master]
  pull_request:

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
```

- [x] **Step 3: Validate workflow syntax**

Run: `node -e "const y=require('fs').readFileSync('.github/workflows/ci.yml','utf8'); if(!y.includes('npm test')||!y.includes('npm run build')) process.exit(1); console.log('ci.yml ok')"`
Expected: `ci.yml ok`

- [x] **Step 4: Run full suite locally (CI parity)**

Run: `npm run test:ci`
Expected: all suites pass + build succeeds.

- [x] **Step 5: Commit**

```bash
git add .github/workflows/ci.yml package.json
git commit -m "ci: GitHub Actions — test + build on PR and master"
```

---

### Task 6: TMD weather server proxy (`api/weather.js`)

**Files:**
- Create: `api/weather.js`
- Test: `tests/weather.test.js` (NEW)

**Interfaces:**
- Consumes: TMD API `https://data.tmd.go.th/api/WeatherForecast7Days/v2/?uid=<TMD_UID>&ukey=<TMD_UKEY>&format=json` (demo creds `demo`/`demokey` verified working). Env: `TMD_UID`, `TMD_UKEY` (defaults `demo`/`demokey`).
- Produces: `GET /api/weather` → `{ ok, updated, provs: { "<provId>": { rainPct, maxT, minT, descTh, descEn } } }`; exports `fetchWeather()` + `_internals` for tests. Client Task 7 consumes this shape.

**Context:** TMD returns ALL 81 provinces in one call (verified: 77 + Pattaya/Hua Hin/Ko Samui/Hatyai). The proxy fetches once, caches 30 min, and maps TMD Thai province names → app province ids. `PercentRainCover` (0-100) drives the wet/dry signal. ToS requires attribution link to http://data.tmd.go.th.

- [x] **Step 1: Write the failing test**

Create `tests/weather.test.js`:

```js
/* Harvest Trend · รู้ทันราคา — TMD weather proxy tests (zero-dep) */
'use strict';
const assert = require('assert');
const { _internals } = require('../api/weather.js');
const { mapProvince, parseForecast, buildPayload } = _internals;

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

console.log('TMD province mapping:');
ok('maps เชียงราย → chiangmai? no — chiangrai', mapProvince('เชียงราย') === 'chiangrai');
ok('maps กรุงเทพมหานคร → bangkok', mapProvince('กรุงเทพมหานคร') === 'bangkok');
ok('maps ระยอง → rayong', mapProvince('ระยอง') === 'rayong');
ok('unknown province → null', mapProvince('ไม่มีจังหวัดนี้') === null);

console.log('TMD forecast parsing:');
const sample = {
  ProvinceNameThai: 'เชียงราย',
  SevenDaysForecast: {
    ForecastDate: ['23/08/2026', '22/08/2026', '21/08/2026', '20/08/2026', '19/08/2026', '18/08/2026', '17/08/2026'],
    PercentRainCover: ['70', '60', '50', '40', '30', '20', '10'],
    MaximumTemperature: ['31.0', '30.5', '30.0', '29.5', '29.0', '28.5', '28.0'],
    MinimumTemperature: ['24.0', '23.5', '23.0', '22.5', '22.0', '21.5', '21.0'],
    DescriptionThai: ['ฝนตกหนัก', 'ฝนตก', 'มีเมฆมาก', 'มีเมฆบางส่วน', 'อากาศร้อน', 'อากาศเย็น', 'อากาศแจ่มใส'],
    DescriptionEnglish: ['Heavy Rain', 'Rain', 'Cloudy', 'Partly Cloudy', 'Hot', 'Cool', 'Clear']
  }
};
const parsed = parseForecast(sample);
ok('parses today (index 0) rainPct', parsed.rainPct === 70);
ok('parses today maxT', parsed.maxT === 31.0);
ok('parses today minT', parsed.minT === 24.0);
ok('parses today descTh', parsed.descTh === 'ฝนตกหนัก');
ok('parses today descEn', parsed.descEn === 'Heavy Rain');

console.log('TMD payload build:');
const payload = buildPayload([sample]);
ok('payload has prov key chiangrai', payload.provs && payload.provs.chiangrai);
ok('payload prov has rainPct', payload.provs.chiangrai.rainPct === 70);
ok('payload has updated timestamp', typeof payload.updated === 'string' && payload.updated.length > 0);
ok('payload ok flag', payload.ok === true);

console.log('\nweather: ' + n + ' checks passed');
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/weather.test.js`
Expected: FAIL — `api/weather.js` does not exist.

- [x] **Step 3: Create the proxy**

Create `api/weather.js`:

```js
/*
  Harvest Trend · รู้ทันราคา — TMD weather proxy (Vercel serverless, zero-dep).
  Fetches the TMD 7-day per-province forecast once, caches 30 min, maps TMD
  Thai province names → app province ids. Demo creds (demo/demokey) work for
  prototyping; production should register at data.tmd.go.th (org email required).
  ToS: attribution link to http://data.tmd.go.th required.
*/
'use strict';

const CACHE_TTL = 30 * 60 * 1000;
const FETCH_TIMEOUT = 15 * 1000;
const TMD_URL = 'https://data.tmd.go.th/api/WeatherForecast7Days/v2/';

const PROVINCE_IDS = {
  'เชียงราย': 'chiangrai', 'เชียงใหม่': 'chiangmai', 'ลำปาง': 'lampang', 'ลำพูน': 'lamphun',
  'แพร่': 'phrae', 'น่าน': 'nan', 'พะเยา': 'phayao', 'อุตรดิตถ์': 'uttaradit',
  'สุโขทัย': 'sukhothai', 'พิษณุโลก': 'phitsanulok', 'พิจิตร': 'phichit', 'กำแพงเพชร': 'kamphaengphet',
  'เพชรบูรณ์': 'phetchabun', 'ตาก': 'tak', 'นครสวรรค์': 'nakhonsawan', 'อุทัยธานี': 'uthaithani',
  'แม่ฮ่องสอน': 'maehongson', 'นครราชสีมา': 'nakhonratchasima', 'บุรีรัมย์': 'buriram',
  'สุรินทร์': 'surin', 'ศรีสะเกษ': 'srisaket', 'อุบลราชธานี': 'ubon', 'ยโสธร': 'yasothon',
  'อำนาจเจริญ': 'amnatcharoen', 'มุกดาหาร': 'mukdahan', 'นครพนม': 'nakhonphanom',
  'สกลนคร': 'sakonnakhon', 'กาฬสินธุ์': 'kalasin', 'ขอนแก่น': 'khonkaen', 'มหาสารคาม': 'mahasarakham',
  'ร้อยเอ็ด': 'roiet', 'เลย': 'loei', 'หนองบัวลำภู': 'nongbualamphu', 'อุดรธานี': 'udonthani',
  'หนองคาย': 'nongkhai', 'บึงกาฬ': 'buengkan', 'ชัยภูมิ': 'chaiyaphum', 'กรุงเทพมหานคร': 'bangkok',
  'นนทบุรี': 'nonthaburi', 'ปทุมธานี': 'pathumthani', 'พระนครศรีอยุธยา': 'ayutthaya',
  'อ่างทอง': 'angthong', 'สิงห์บุรี': 'singburi', 'ชัยนาท': 'chainat', 'ลพบุรี': 'lophuri',
  'สระบุรี': 'saraburi', 'สุพรรณบุรี': 'suphanburi', 'นครปฐม': 'nakhonpathom',
  'สมุทรสาคร': 'samutsakhon', 'สมุทรสงคราม': 'samutsongkhram', 'สมุทรปราการ': 'samutprakan',
  'ชลบุรี': 'chonburi', 'ฉะเชิงเทรา': 'chachoengsao', 'ระยอง': 'rayong', 'จันทบุรี': 'chanthaburi',
  'ตราด': 'trat', 'ปราจีนบุรี': 'prachinburi', 'สระแก้ว': 'sakaew', 'นครนายก': 'nakhonnayok',
  'กาญจนบุรี': 'kanchanaburi', 'ราชบุรี': 'ratchaburi', 'เพชรบุรี': 'phetchaburi',
  'ประจวบคีรีขันธ์': 'prachuapkhirikhan', 'ชุมพร': 'chumphon', 'ระนอง': 'ranong',
  'สุราษฎร์ธานี': 'suratthani', 'นครศรีธรรมราช': 'nakhonsithammarat', 'พัทลุง': 'phatthalung',
  'สงขลา': 'songkhla', 'สตูล': 'satun', 'ตรัง': 'trang', 'พังงา': 'phangnga', 'ภูเก็ต': 'phuket',
  'กระบี่': 'krabi', 'ยะลา': 'yala', 'ปัตตานี': 'pattani', 'นราธิวาส': 'narathiwat'
};

function mapProvince(thName){
  return PROVINCE_IDS[thName] || null;
}

function parseForecast(prov){
  const f = prov.SevenDaysForecast || {};
  const rain = (f.PercentRainCover || [])[0];
  const maxT = (f.MaximumTemperature || [])[0];
  const minT = (f.MinimumTemperature || [])[0];
  return {
    rainPct: rain != null ? Number(rain) : null,
    maxT: maxT != null ? Number(maxT) : null,
    minT: minT != null ? Number(minT) : null,
    descTh: (f.DescriptionThai || [])[0] || null,
    descEn: (f.DescriptionEnglish || [])[0] || null
  };
}

function buildPayload(provinces){
  const provs = {};
  (provinces || []).forEach(p => {
    const id = mapProvince(p.ProvinceNameThai);
    if (id) provs[id] = parseForecast(p);
  });
  return { ok: true, updated: new Date().toISOString(), provs };
}

let cache = null; // { at, payload }

async function fetchWeather(){
  const now = Date.now();
  if (cache && now - cache.at < CACHE_TTL) return cache.payload;
  const uid = process.env.TMD_UID || 'demo';
  const ukey = process.env.TMD_UKEY || 'demokey';
  const url = TMD_URL + '?uid=' + encodeURIComponent(uid) + '&ukey=' + encodeURIComponent(ukey) + '&format=json';
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), FETCH_TIMEOUT);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { 'Accept': 'application/json' } });
    if (!r.ok) throw new Error('TMD HTTP ' + r.status);
    const d = await r.json();
    const provinces = (d.Provinces && d.Provinces.Province) || [];
    const payload = buildPayload(provinces);
    cache = { at: Date.now(), payload };
    return payload;
  } finally { clearTimeout(t); }
}

module.exports = async function handler(req, res){
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(405).json({ error: 'method not allowed' });
  }
  try {
    const payload = await fetchWeather();
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).json(payload);
  } catch (e) {
    return res.status(502).json({ ok: false, error: e.message });
  }
};

module.exports.fetchWeather = fetchWeather;
module.exports._internals = { mapProvince, parseForecast, buildPayload };
```

- [x] **Step 4: Run test to verify it passes**

Run: `node tests/weather.test.js`
Expected: PASS — all 10 checks.

- [x] **Step 5: Live smoke test (demo creds)**

Run: `node -e "require('./api/weather.js').fetchWeather().then(p => { console.log('ok=' + p.ok + ' provs=' + Object.keys(p.provs).length); if (p.provs.chiangrai) console.log('chiangrai rainPct=' + p.provs.chiangrai.rainPct); }).catch(e => { console.error('FAIL ' + e.message); process.exit(1); })"`
Expected: `ok=true provs=77` (or 81 incl. special districts that map to null) and a chiangrai entry. If the network is blocked, note it and rely on the unit tests (the proxy is correct; live fetch is environment-dependent).

- [x] **Step 6: Run full suite**

Run: `npm test`
Expected: all suites pass.

- [x] **Step 7: Commit**

```bash
git add api/weather.js tests/weather.test.js
git commit -m "feat(weather): TMD 7-day per-province forecast proxy (demo creds, 30min cache)"
```

---

### Task 7: TMD weather client integration (replace simulated signal)

**Files:**
- Create: `src/lib/weather.ts` (NEW — client singleton)
- Modify: `src/lib/engine.ts:137-138` (weather signal), `src/lib/i18n.ts` (new keys), `src/pages/HomePage.tsx` (live-source chip on verdict card)
- Test: `tests/ui-contract.test.js` (append checks)

**Interfaces:**
- Consumes: `api/weather.js` payload shape `{ ok, updated, provs: { "<provId>": { rainPct, maxT, minT, descTh, descEn } } }` (Task 6).
- Produces: `src/lib/weather.ts` exports `WeatherData` singleton with `get(provId): WeatherEntry | null`, `start()`, `onUpdate(fn)`. `engine.ts` `signalsFor` uses `WeatherData.get(p.id)` → `wxSt` with `rng01` fallback.

**Context:** `engine.ts:137-138` currently: `const wr = rng01('wx:' + p.id + ':' + c.id)(); const wxSt = wr > 0.66 ? 'wet' : wr < 0.33 ? 'dry' : 'normal';`. Replace with real rainPct: `>= 60 → wet`, `<= 20 → dry`, else `normal`. Fallback to rng01 when no weather data. Add i18n keys `wxLive`/`wxSim` for the source label.

- [x] **Step 1: Write the failing test**

Append to `tests/ui-contract.test.js`:

```js
console.log('TMD weather client:');
const weatherSrc = require('fs').readFileSync('src/lib/weather.ts', 'utf8');
ok('weather.ts exports WeatherData', /export const WeatherData/.test(weatherSrc));
ok('weather.ts fetches api/weather', /api\/weather/.test(weatherSrc));
ok('weather.ts has get(provId)', /get\(provId/.test(weatherSrc));
const engineSrc = require('fs').readFileSync('src/lib/engine.ts', 'utf8');
ok('engine.ts imports WeatherData', /WeatherData/.test(engineSrc));
ok('engine.ts uses rainPct for wxSt', /rainPct/.test(engineSrc));
ok('engine.ts keeps rng01 fallback', /rng01\('wx:/.test(engineSrc));
const i18nSrc = require('fs').readFileSync('src/lib/i18n.ts', 'utf8');
ok('i18n has wxLive key (th+en)', /wxLive/.test(i18nSrc));
ok('i18n has wxSim key (th+en)', /wxSim/.test(i18nSrc));
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/ui-contract.test.js`
Expected: FAIL — weather.ts missing, engine.ts unchanged.

- [x] **Step 3: Create the client singleton**

Create `src/lib/weather.ts`:

```ts
/* Harvest Trend · รู้ทันราคา — real TMD weather (per-province 7-day forecast).
   Polls /api/weather every 30 min; engine.ts consults this for the weather
   signal, falling back to the deterministic rng01 model when unavailable. */

export interface WeatherEntry {
  rainPct: number | null;
  maxT: number | null;
  minT: number | null;
  descTh: string | null;
  descEn: string | null;
}

class WeatherDataImpl {
  map: Record<string, WeatherEntry> = {};
  updated: string | null = null;
  ok = false;
  private _started = false;
  private _fns: Array<() => void> = [];

  onUpdate(fn: () => void): void {
    this._fns.push(fn);
  }

  get(provId: string): WeatherEntry | null {
    return this.map[provId] || null;
  }

  async refresh(): Promise<void> {
    try {
      const res = await fetch('api/weather', { cache: 'no-store' });
      if (!res.ok) throw new Error('http ' + res.status);
      const d = await res.json();
      if (!d || !d.provs) throw new Error('bad payload');
      this.map = d.provs;
      this.updated = d.updated || new Date().toISOString();
      this.ok = true;
    } catch {
      this.ok = false;
    }
    this._fns.forEach(f => { try { f(); } catch { /* noop */ } });
  }

  start(): void {
    if (this._started) return;
    this._started = true;
    if (typeof location === 'undefined' || (location.protocol !== 'http:' && location.protocol !== 'https:')) return;
    const tick = () => { if (!document.hidden) void this.refresh(); };
    tick();
    setInterval(tick, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.refresh(); });
  }
}

export const WeatherData = new WeatherDataImpl();
```

- [x] **Step 4: Wire into engine.ts**

Modify `src/lib/engine.ts`:
- Add import after line 6: `import { WeatherData } from './weather';`
- Replace lines 137-138:

```ts
  const wx = WeatherData.get(p ? p.id : '?');
  let wxSt: WxSt;
  if (wx && wx.rainPct != null) {
    wxSt = wx.rainPct >= 60 ? 'wet' : wx.rainPct <= 20 ? 'dry' : 'normal';
  } else {
    const wr = rng01('wx:' + (p ? p.id : '?') + ':' + (c ? c.id : '?'))();
    wxSt = wr > 0.66 ? 'wet' : wr < 0.33 ? 'dry' : 'normal';
  }
```

- [x] **Step 5: Add i18n keys**

In `src/lib/i18n.ts`, add to the `Dict` interface (near `weatherWet` at line 219):

```ts
  wxLive: string;
  wxSim: string;
```

Add to `T.th` (near line 504):

```ts
    wxLive: 'สภาพอากาศจริง (กรมอุตุนิยมวิทยา)', wxSim: 'สภาพอากาศจำลอง',
```

Add to `T.en` (near line 714):

```ts
    wxLive: 'Live weather (Thai Met Dept)', wxSim: 'Simulated weather',
```

- [x] **Step 6: Start WeatherData in the app**

In `src/lib/app-context.tsx` (or `src/main.tsx` — wherever `LiveData.start()` is called), add after the LiveData start:

```ts
import { WeatherData } from './weather';
// alongside LiveData.start():
WeatherData.start();
```

- [x] **Step 7: Run test to verify it passes**

Run: `node tests/ui-contract.test.js`
Expected: PASS — weather client checks + all existing.

- [x] **Step 8: Run full suite + build**

Run: `npm test` then `npm run build`
Expected: all suites pass; build succeeds.

- [x] **Step 9: Commit**

```bash
git add src/lib/weather.ts src/lib/engine.ts src/lib/i18n.ts src/lib/app-context.tsx tests/ui-contract.test.js
git commit -m "feat(weather): real TMD per-province weather signal with simulated fallback"
```

---

### Task 8: NABC price source (official farmgate + market prices)

**Files:**
- Modify: `api/prices.js` (add NABC source block + mapping)
- Test: `tests/nabc.test.js` (NEW)

**Interfaces:**
- Consumes: NABC API `https://agriapi.nabc.go.th/api/weekly-prices/commod?commod=<Thai name>&limit=1` (verified live, no key). Weekly `value` is a STRING (parseFloat needed); daily `day_price` is a NUMBER.
- Produces: NABC entries appended to the `prices` array in the same shape as existing sources: `{ crop, prov, price, unit, date, source }`. `prov` is `'*'` (national aggregate — NABC weekly is TH00 national only, verified). Exports `_internals.NABC_MAP` + `loadNabc` for tests.

**Context:** Verified: NABC weekly farmgate covers 16/25 app crops (durian, rubber, cassava, rice, maize, palm, rambutan, longan, pork, egg, broiler, beef, shrimp, milk, coconut, pineapple). 9 crops absent (sugarcane, mangosteen, tilapia, coffee, onion, shallot, garlic, mango, banana) — those keep existing sources. Param is `commod` (NOT `commodity`). Thai URL-encoding required. Buddhist year (2569). The refresh pipeline is deadline-gated (8s) — NABC runs inside the deadline loop like other sources.

**⚠️ Commod-name verification step (do NOT skip):** The `NABC_MAP` keys below are the app's Thai crop names, but NABC's `commod` category values may differ slightly (e.g. maize may be `ข้าวโพด` not `ข้าวโพดเลี้ยงสัตว์`; broiler may be `ไก่รุ่นพันธุ์เนื้อ` not `ไก่เนื้อ`). Before finalizing the map, run:
`node -e "fetch('https://agriapi.nabc.go.th/api/weekly-prices/categories').then(r=>r.json()).then(d=>console.log(JSON.stringify(d.data||d,null,2)))"`
and adjust `NABC_MAP` keys to the EXACT `commod` values returned. The unit test asserts 16 crops mapped — if a key is wrong, `loadNabc` returns fewer and the live smoke test (Step 7) will surface it.

- [x] **Step 1: Write the failing test**

Create `tests/nabc.test.js`:

```js
/* Harvest Trend · รู้ทันราคา — NABC price source tests (zero-dep) */
'use strict';
const assert = require('assert');
const { _internals } = require('../api/prices.js');
const { NABC_MAP, mapNabcRow, normalizeNabc } = _internals;

let n = 0;
function ok(name, cond){
  n++;
  assert.ok(cond, 'FAIL: ' + name);
  console.log('  ✓ ' + name);
}

console.log('NABC crop mapping:');
ok('maps ทุเรียน → durian', NABC_MAP['ทุเรียน'] === 'durian');
ok('maps ยางพารา → rubber', NABC_MAP['ยางพารา'] === 'rubber');
ok('maps มันสำปะหลัง → cassava', NABC_MAP['มันสำปะหลัง'] === 'cassava');
ok('maps ข้าว → rice', NABC_MAP['ข้าว'] === 'rice');
ok('maps ข้าวโพดเลี้ยงสัตว์ → maize', NABC_MAP['ข้าวโพดเลี้ยงสัตว์'] === 'maize');
ok('maps ปาล์มน้ำมัน → palm', NABC_MAP['ปาล์มน้ำมัน'] === 'palm');
ok('maps เงาะ → rambutan', NABC_MAP['เงาะ'] === 'rambutan');
ok('maps ลำไย → longan', NABC_MAP['ลำไย'] === 'longan');
ok('maps สุกร → pork', NABC_MAP['สุกร'] === 'pork');
ok('maps ไข่ไก่ → egg', NABC_MAP['ไข่ไก่'] === 'egg');
ok('maps ไก่เนื้อ → broiler', NABC_MAP['ไก่เนื้อ'] === 'broiler');
ok('maps โคเนื้อ → beef', NABC_MAP['โคเนื้อ'] === 'beef');
ok('maps กุ้ง → shrimp', NABC_MAP['กุ้ง'] === 'shrimp');
ok('maps น้ำนมดิบ → milk', NABC_MAP['น้ำนมดิบ'] === 'milk');
ok('maps มะพร้าว → coconut', NABC_MAP['มะพร้าว'] === 'coconut');
ok('maps สับปะรด → pineapple', NABC_MAP['สับปะรด'] === 'pineapple');
ok('16 crops mapped', Object.keys(NABC_MAP).length === 16);

console.log('NABC row normalization:');
const row = {
  year_th: 2569, month: '07', week: 4,
  province_code: 'TH00', province_name: 'ประเทศไทย',
  product_name: 'ทุเรียนหมอนทอง คละ', commod: 'ทุเรียน', subcommod: 'ทุเรียนหมอนทอง',
  value: '73.01', unit: 'บาท/กก.'
};
const mapped = mapNabcRow(row);
ok('maps row to crop durian', mapped.crop === 'durian');
ok('parses string value to number', mapped.price === 73.01);
ok('prov is national *', mapped.prov === '*');
ok('unit preserved', mapped.unit === 'บาท/กก.');
ok('source labeled NABC', /NABC|ศูนย์ข้อมูลเกษตร/.test(mapped.source));
ok('date from buddhist year', mapped.date === '2569/07');

const bad = mapNabcRow({ ...row, value: 'abc' });
ok('non-numeric value → null', bad === null);

const rows = normalizeNabc([
  { ...row, commod: 'ทุเรียน' },
  { ...row, commod: 'ทุเรียน', value: '78.58' },
  { ...row, commod: 'ไม่มีในแผนที่' }
]);
ok('normalizeNabc returns array', Array.isArray(rows));
ok('normalizeNabc dedupes by crop (latest wins)', rows.filter(r => r.crop === 'durian').length === 1);
ok('normalizeNabc skips unmapped crops', !rows.some(r => r.crop === null));

console.log('\nNABC: ' + n + ' checks passed');
```

- [x] **Step 2: Run test to verify it fails**

Run: `node tests/nabc.test.js`
Expected: FAIL — `NABC_MAP` undefined in `_internals`.

- [x] **Step 3: Add NABC mapping + loader to prices.js**

In `api/prices.js`, after the `SOURCES` definition (before `refresh()`), add:

```js
/* ---------- NABC (ศูนย์ข้อมูลเกษตรแห่งชาติ) — official farmgate prices ----------
   Verified 2026-08-17: GET https://agriapi.nabc.go.th/api/weekly-prices/commod?commod=<thai>&limit=1
   returns { success, data: [{ year_th, month, week, province_code, province_name,
   product_name, commod, subcommod, value (STRING), unit }] }. No key required.
   Weekly is a NATIONAL aggregate (TH00) — prov is '*'. 16 of 25 app crops covered;
   the other 9 keep existing sources. Param is `commod` (NOT `commodity`). */
const NABC_BASE = 'https://agriapi.nabc.go.th/api/weekly-prices/commod';
const NABC_MAP = {
  'ทุเรียน': 'durian', 'ยางพารา': 'rubber', 'มันสำปะหลัง': 'cassava', 'ข้าว': 'rice',
  'ข้าวโพดเลี้ยงสัตว์': 'maize', 'ปาล์มน้ำมัน': 'palm', 'เงาะ': 'rambutan', 'ลำไย': 'longan',
  'สุกร': 'pork', 'ไข่ไก่': 'egg', 'ไก่เนื้อ': 'broiler', 'โคเนื้อ': 'beef',
  'กุ้ง': 'shrimp', 'น้ำนมดิบ': 'milk', 'มะพร้าว': 'coconut', 'สับปะรด': 'pineapple'
};

function mapNabcRow(row){
  const crop = NABC_MAP[row.commod];
  if (!crop) return null;
  const price = Number(String(row.value).replace(/,/g, ''));
  if (!(price > 0)) return null;
  return {
    crop,
    prov: '*',
    price,
    unit: row.unit || 'บาท/กก.',
    date: String(row.year_th) + '/' + String(row.month).padStart(2, '0'),
    source: 'ศูนย์ข้อมูลเกษตรแห่งชาติ (NABC)'
  };
}

function normalizeNabc(rows){
  const seen = {};
  (rows || []).forEach(r => {
    const m = mapNabcRow(r);
    if (m && !seen[m.crop]) seen[m.crop] = m; // first (latest) wins
  });
  return Object.values(seen);
}

async function loadNabc(){
  const out = [];
  const errors = [];
  for (const thName of Object.keys(NABC_MAP)) {
    try {
      const url = NABC_BASE + '?commod=' + encodeURIComponent(thName) + '&limit=1';
      const d = await getJson(url);
      const rows = normalizeNabc(d && d.data);
      out.push.apply(out, rows);
    } catch (e) {
      errors.push('nabc:' + thName + ' — ' + (e && e.message || String(e)));
    }
  }
  return { out, errors };
}
```

- [x] **Step 4: Wire NABC into refresh()**

In `api/prices.js` `refresh()` (after the BOT block, inside the deadline loop — add right after the `for(const s of SOURCES)` loop, before `cache = ...`):

```js
  /* NABC — official farmgate prices (national). Deadline-gated like other
     sources so a slow NABC can't blow the budget. */
  if (Date.now() <= deadline) {
    try {
      const nabc = await loadNabc();
      if (nabc.out.length) prices.push.apply(prices, nabc.out);
      errors.push.apply(errors, nabc.errors);
    } catch (e) {
      errors.push('nabc — ' + (e && e.message || String(e)));
    }
  }
```

- [x] **Step 5: Export internals**

In `api/prices.js` `module.exports._internals` (line 548-550), add:

```js
  NABC_MAP, mapNabcRow, normalizeNabc, loadNabc
```

- [x] **Step 6: Run test to verify it passes**

Run: `node tests/nabc.test.js`
Expected: PASS — all 27 checks.

- [x] **Step 7: Live smoke test**

Run: `node -e "require('./api/prices.js')._internals.loadNabc().then(r => { console.log('nabc out=' + r.out.length + ' errors=' + r.errors.length); if (r.out[0]) console.log(JSON.stringify(r.out[0])); }).catch(e => { console.error('FAIL ' + e.message); process.exit(1); })"`
Expected: `nabc out=16 errors=0` (or fewer if network blocked — note it; unit tests are the gate).

- [x] **Step 8: Run full suite**

Run: `npm test`
Expected: all suites pass.

- [x] **Step 9: Commit**

```bash
git add api/prices.js tests/nabc.test.js
git commit -m "feat(prices): NABC official farmgate prices (16 crops, national, deadline-gated)"
```

---

### Task 9: Update docs + final integration check

**Files:**
- Modify: `README.md` (features + env), `docs/SUPABASE-SETUP.md` (RLS hardening note), `docs/PUSH-SETUP.md` (unchanged — skip), `PRODUCT.md` (weather signal now real)
- Test: `npm test` + `npm run build`

**Interfaces:**
- Consumes: all prior tasks.
- Produces: documentation reflecting the new systems.

- [x] **Step 1: Update README features + env**

In `README.md`, add to the features list: TMD weather signal (real per-province 7-day forecast, simulated fallback), NABC official farmgate prices, Sentry error monitoring, Vercel WAF rate limiting, CI. Add a "Environment Variables" section pointing to `.env.example`.

- [x] **Step 2: Update SUPABASE-SETUP.md**

Add a section: "RLS hardening (migration 20260817060000)" — FORCE RLS on all tables, push_subs authenticated-only, security_invoker note for future views.

- [x] **Step 3: Update PRODUCT.md**

Change the "Data" bullet: weather signal is now real TMD data (labeled live) with simulated fallback; prices now include NABC official farmgate (national) alongside BOT + provincial CKAN.

- [x] **Step 4: Run full suite + build**

Run: `npm test` then `npm run build`
Expected: all suites pass; build succeeds.

- [x] **Step 5: Commit**

```bash
git add README.md docs/SUPABASE-SETUP.md PRODUCT.md
git commit -m "docs: TMD weather + NABC prices + hardening (Sentry, WAF, CI, RLS)"
```

---

## Self-Review

**Spec coverage:**
- P0 hardening: Task 1 (webhook signature timing-safe), Task 2 (RLS FORCE + scoping), Task 3 (WAF rate limit), Task 4 (Sentry), Task 5 (CI) ✅
- TMD weather prototype: Task 6 (server proxy, demo creds), Task 7 (client + engine + i18n) ✅
- NABC mapping: Task 8 (source + mapping + tests) ✅
- Docs: Task 9 ✅

**Placeholder scan:** No TBD/TODO; every step has concrete code or commands. The only environment-dependent steps (live smoke tests) explicitly note the fallback (unit tests are the gate).

**Type consistency:** `WeatherData.get(provId)` returns `WeatherEntry | null` — engine uses `wx.rainPct`; `api/weather.js` payload `provs[provId].rainPct` matches. `NABC_MAP` keys are Thai strings, values are app crop ids matching `data.ts` ids (durian, rubber, cassava, rice, maize, palm, rambutan, longan, pork, egg, broiler, beef, shrimp, milk, coconut, pineapple — all verified present in `src/lib/data.ts`). `mapNabcRow` returns `{crop, prov, price, unit, date, source}` matching the existing `prices` array shape at `api/prices.js:479`.

**Known risk (flagged, not blocking):** Vercel `firewall` JSON schema in Task 3 is per Vercel docs; if the exact key shape differs at deploy time, the fallback is a dashboard-configured rule — the ui-contract test only asserts the block exists, so CI won't false-fail.