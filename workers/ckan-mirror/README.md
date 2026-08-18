# harvest-ckan-mirror — data.go.th CKAN mirror (Cloudflare Worker)

**Why:** `data.go.th` (Thai government CKAN open-data portal) sits behind a
Cloudflare WAF that blocks **datacenter egress IPs** — verified 2026-08-17:
the same CKAN URL returns `success:true` from a residential IP but
`HTTP 403` from **both** Vercel's function IPs **and** Cloudflare Workers
egress IPs. The Vercel-side mitigations (UA rotation, retries, BOT-first)
keep the app alive but lose the provincial CKAN datasets.

**Current status (2026-08-18): deployed and LIVE for NABC.**
- **NABC proxy (`GET /nabc?commod=…`): working in production.** `api/nabc.js`
  tries this mirror first (Vercel→worker→NABC), falls back to direct NABC
  only if the worker is unreachable. Verified end-to-end: `/api/prices` in
  production returns all 16 NABC national farmgate entries. Set via
  `NABC_MIRROR_URL` in Vercel env.
- **CKAN mirror still blocked:** data.go.th WAF 403s this worker's egress
  (26/26), so the KV snapshot holds only empty arrays — `CKAN_MIRROR_URL`
  must **not** be set in Vercel (would report `mirror:"up"` with no data).
  The CKAN path only becomes useful if an official `api.data.go.th` token
  (or DGA whitelisting) unlocks the API from a datacenter
  (`api.data.go.th` 403s from CF egress at the root path — untested with a
  real token; registration available at `opend.data.go.th/register_api`).

**Conclusion:** NABC farmgate prices are LIVE end-to-end through this
worker. The CKAN provincial/OAE datasets remain unreachable from any
datacenter (Vercel + Cloudflare both 403) until an official
`api.data.go.th` token or DGA whitelist exists — the app covers that gap
with BOT (ธปท.) + NABC national + honestly-labelled seasonal estimates.

## Deploy (for future reference)

```bash
npx wrangler login

# 1. create the KV namespace and paste its id into wrangler.toml
npx wrangler kv namespace create CKAN_KV

# 2. protect POST /refresh from anonymous callers
npx wrangler secret put REFRESH_TOKEN

# 3. deploy (from this directory so wrangler.toml is found; a stray root
#    wrangler.jsonc from `wrangler deploy` autoconfig can shadow it)
npx wrangler deploy --config wrangler.toml
```

Deployed URL: `https://harvest-ckan-mirror.harvest-trend.workers.dev`
(subdomain `harvest-trend` registered 2026-08-17; KV namespace
`CKAN_KV` = `eb3acec6ecc943fda3e64b925e48b28a`; the 6-hourly cron is
**paused** in `wrangler.toml` — see the comment there for why, and how to
re-enable it once a real data path exists).

## Verify

```bash
# health + counts (updated_at = last refresh attempt; null until the first one runs)
curl https://harvest-ckan-mirror.harvest-trend.workers.dev/

# full snapshot
curl https://harvest-ckan-mirror.harvest-trend.workers.dev/snapshot | head -c 500
```

## If a data path is ever unlocked

1. Set `CKAN_MIRROR_URL = https://harvest-ckan-mirror.harvest-trend.workers.dev`
   in Vercel production, then redeploy.
2. `api/prices.js` then tries, in order:
   1. **mirror** (`GET {CKAN_MIRROR_URL}/snapshot`) — raw records from KV
   2. **direct data.go.th** — only if the mirror is unreachable
   3. **BOT (ธปท.)** — always runs, never gated by the deadline
3. The API response reports `mirror: "up" | "down" | "off"` so you can tell
   at a glance which path served the data.

## Notes

- **KV budget:** 26 datasets, each a few hundred records max. The snapshot is
  a single KV value written atomically; a partial upstream failure never
  corrupts the previous snapshot.
- **Sync:** the `RESOURCE_IDS` list in `src/core.mjs` mirrors the datasets in
  `api/prices.js`. If datasets are added/removed there, update both. A
  mismatch is never fatal — the missing resource simply falls back to direct
  fetch.
- **Test locally:** `node tests/ckan-mirror.test.mjs` (runs the core fetch /
  snapshot logic against a fake fetcher; no Cloudflare runtime needed).
- **Costs:** free-tier friendly. The cron is currently **paused** (0 scheduled
  refreshes/day). Subrequest budget measured on real data (2026-08-17): 28
  subrequests per refresh (26 datasets; only 2 exceed 100 rows → 2 pages each),
  well under the free-plan cap of 50 subrequests per invocation — this applies
  if/when the cron is re-enabled after a real data path exists.
