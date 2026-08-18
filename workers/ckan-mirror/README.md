# harvest-ckan-mirror — data.go.th CKAN mirror (Cloudflare Worker)

**Why:** `data.go.th` (Thai government CKAN open-data portal) sits behind a
Cloudflare WAF that blocks **datacenter egress IPs** — verified 2026-08-17:
the same CKAN URL returns `success:true` from a residential IP but
`HTTP 403` from **both** Vercel's function IPs **and** Cloudflare Workers
egress IPs. The Vercel-side mitigations (UA rotation, retries, BOT-first)
keep the app alive but lose the provincial CKAN datasets.

**Current status (2026-08-17): deployed but NOT wired into Vercel.**
The premise that Cloudflare's own network would bypass the WAF proved false
in production — a live `/refresh` on the deployed worker returned
`HTTP 403` for all 26 resources, so the KV snapshot holds only empty arrays.
Alternatives were investigated with evidence:

- `api.data.go.th` (official token route) — also `403` from Cloudflare egress
  at the root path (untested with a real token).
- `agriapi.nabc.go.th` (OAE NABC API) — root page `200`, and the weekly
  farmgate path **`/api/weekly-prices/commod?commod=<ไทย>` WORKS** (verified
  again 2026-08-18: returns real records for 16 crops — see `api/nabc.js`).
  The daily paths (`/api/daily-prices*`) still `404` "Cannot GET". NABC is
  therefore a live source in `api/prices.js` (national `prov:'*'` fallback),
  but it is fetched from Vercel directly, not via this mirror.
- `opend.data.go.th` — reachable (302), token registration available at
  `/register_api/`.

**Conclusion:** the mirror only becomes useful if an official
`api.data.go.th` token (or DGA whitelisting) unlocks the API from a
datacenter. Until then `CKAN_MIRROR_URL` must **not** be set in Vercel —
an all-empty snapshot would make `api/prices.js` report `mirror:"up"` with no
data (violates the project's data-honesty principle). The app runs on
BOT (ธปท.) + direct-fetch fallback as before.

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
