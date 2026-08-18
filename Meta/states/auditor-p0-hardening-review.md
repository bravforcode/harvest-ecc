# auditor — P0 hardening review (feat/p0-hardening-tmd-nabc)

- date: 2026-08-18 · read-only · base origin/master, HEAD b1c1233
- VERDICT: APPROVE-WITH-NITS (no HIGH). 610 tests pass locally (npm test).

## Key findings (see session report)
1. MED — followers PII: api/line-webhook.js:515 `access:'public'` + addRandomSuffix:false
   → LINE userIds world-readable at deterministic blob URL.
2. MED — demo mode (line-webhook.js:554-558) bypasses signature; unauthenticated
   calls trigger full fetchPrices() refresh (~26 upstream gov fetches on cold instance).
3. MED — api/_sentry.js:36 captureException is fire-and-forget; no Sentry.flush()
   before Vercel instance teardown → errors can be lost.
4. MED — vercel.json rules: /api/track (30/60s) may be shadowed by /api/* (100/10s)
   if Vercel first-match-wins; reorder or verify.
5. MED — api/nabc.js: no captureError; fetchNabc failures only in internal cache.errors,
   never surfaced → silent data gaps.
6. LOW — weather.js/nabc.js no in-flight dedup (prices.js has it, line 461/516).
7. LOW — nabc deadline (nabc.js:35,89) ineffective: all 16 fetches start before check;
   real bound is FETCH_TIMEOUT 3.5s.
8. LOW — vite sourcemap:true (vite.config.mts:62) keeps .map in dist (no
   deleteSourcemapsAfterUpload) → full source served in prod.
9. INFO — tests: rls.test.js:27 (security_invoker) tests only a comment; :29 also
   matches comment text; negative regexes don't span newlines (formatting bypass).
   ui-contract firewall checks don't assert limit/conditions.
10. INFO — main.tsx:10 comment claims "before any other module import" — imports hoisted.
11. INFO — 502 handlers leak e.message (weather.js:158, prices.js:566).

## Verified-OK
- verifySignature: length check before timingSafeEqual (line-webhook.js:416-418),
  lenient base64 can't throw, tests guard regression to ===.
- RLS 0600: FORCE syntax valid; ALTER POLICY names match 0200; no GRANTs; no
  FOR-less policies (checked init.sql:80-86); service role still bypasses.
- engine.ts: only WeatherLive override added; sim path intact (diff vs master).
- Sentry client: env-gated, no secrets; DSN public by design; .env ignored.
- weather.js TMD creds env-only, demo defaults documented, stale-while-refresh OK.
- nabc.js parsing robust (comma/unit/NaN guards), SSRF-safe fixed URLs.

## Handoff
- delegate to: researcher (verify Vercel firewall first-match semantics),
  coder (apply nits), librarian (none).