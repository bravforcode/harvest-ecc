# Enterprise/Commercial Readiness Audit — 2026-08-18

Scope: does the current live-data stack and codebase support taking Harvest Trend from
hackathon prototype toward a commercial/"enterprise" product? This audit deliberately does
**not** repeat the 2026-08-17 P0 hardening research (security/RLS/TMD/NABC integration —
see `docs/research/2026-08-17-features-deep-research.md`, now implemented and merged into
this branch, 610/610 tests passing). It targets two questions that gate everything else:
can the data be used commercially, and how much of the product is real vs. simulated today.

Evidence tags: **[VERIFIED: source]** = fetched/read directly this session.
**[UNVERIFIED]** = could not confirm, stated as a gap, not asserted either way.

## Bottom line

**No — not commercially viable as currently built, and the blocker is not the one
originally suspected.** Prior research flagged OAE's CKAN catalog (`catalog.oae.go.th`) as
CC BY-NC. That turned out to be moot: **the app never calls it** [VERIFIED — grep of every
fetch target in `api/prices.js`, `api/nabc.js`, `workers/ckan-mirror/src/core.mjs` hits only
`data.go.th`, `agriapi.nabc.go.th`, `app.bot.or.th`, `data.tmd.go.th`]. The real blockers are
different and, if anything, murkier: every source the code *does* touch has either an
unconfirmable license, a "rights reserved" notice, or a documented access failure from
Vercel's own IP range. On top of that, the product itself is majority-synthetic: the
verdict-driving price trend is always mock-generated, real data only nudges a single
current-price scalar, and roughly 20% of crops have zero live-data code path at all.

None of this is a reason to panic — it's a hackathon PWA on free-tier infra, which is fine
for what it is. It's a reason not to describe "enterprise unicorn" as a roadmap away.

## 1. Data licensing (per source actually used by the code)

| Source | Used in | Commercial-use status | Blocker |
|---|---|---|---|
| **data.go.th CKAN** (national mirror) | `api/prices.js:10,90`, `workers/ckan-mirror/src/core.mjs:3,68` | Mixed per-dataset. Trat durian resource → license `"Open Data Common"` [VERIFIED: package_show API]. OAE cassava resource → license `"อื่นๆ"` ("Other"/unspecified) [VERIFIED: package_show API]. Platform-default "DGA Open Government License" text not extractable this session [UNVERIFIED]. | **Functional, documented by the project itself**: `data.go.th` returns HTTP 403 to Vercel/Cloudflare Workers datacenter IPs (`workers/ckan-mirror/README.md:3-13`) — the mirror worker exists specifically to route around this and is deployed but not wired into the main app's request path. |
| **NABC** (`agriapi.nabc.go.th`) | `api/nabc.js:3,52` | [UNVERIFIED] — the API's own terms/contact pages returned HTTP 403 to fetch tooling; no license text locatable. Free + no API key ≠ license to redistribute commercially. | None technical (works today), but zero paper trail if challenged. |
| **BOT** (`app.bot.or.th/BTWS_STAT`, scraped as HTML) | `api/prices.js:13,347-361`, with rotating User-Agents to dodge blocking (`prices.js:14-17`) | Page footer reads **"สงวนลิขสิทธิ์"** ("copyright reserved") [VERIFIED, fetched page]. BOT's actual developer-API terms (`portal.api.bot.or.th/terms`) are silent on this — they scope to the *different* official API, not the statistics page being scraped. | UA-spoofing a page marked all-rights-reserved is a legal-risk signal, not a grant. |
| **TMD** (`data.tmd.go.th`) | `api/weather.js:5,71` | No ToS text found on the API index page [VERIFIED, fetched]. | Ships with `uid=demo`/`ukey=demokey` fallback; production needs org registration with a non-free-webmail email (from 2026-08-17 research, not re-verified here). |
| **OAE CKAN** (`catalog.oae.go.th`, CC BY-NC) | **Not called anywhere in current code** | N/A | N/A — was a researched-but-unintegrated source; irrelevant to current risk. |

**Implication**: there is no source in the live-data stack today with an unambiguous
"yes, commercial use is fine" answer. A real commercial launch needs either (a) direct
outreach to NABC/BOT/OAE for a written data-use agreement, or (b) a licensed commercial data
provider as a substitute. This is a business-development task, not an engineering one — no
amount of additional hardening resolves it.

## 2. How much of the product is real data, quantified

`src/lib/engine.ts:53-76` — `priceAt()` **always** builds a fully synthetic price
(`base × seasonal × regionFactor × sinusoidal-noise`, seeded off crop+province) and only
*optionally* rescales it by a `liveAnchorK()` multiplier when a live match exists
[VERIFIED: engine.ts:53-76]. That multiplier touches only the current-week anchor — the
26-week history and 4-week forecast (`priceSeriesFor`, engine.ts:83-88) loop the same mock
function for every other week, so **even a "live" combo has a 100% synthetic trend shape**;
the buy/sell/wait verdict is computed off momentum on that mostly-synthetic series
[VERIFIED: engine.ts:83-165].

Coverage math [VERIFIED: `api/prices.js:123-285`, `api/nabc.js:8-25`, cross-checked against
the 25-crop list in PRODUCT.md]:
- 16 of 25 crops resolve through a NABC **national-aggregate** entry (`prov: '*'`) — one
  number gets broadcast as "live" to all 77 provinces for that crop, not true per-province
  data, via the fallback logic in `src/lib/live.ts:25-31`.
- **5 of 25 crops (mangosteen, tilapia, onion, shallot, garlic) have zero live-data code
  path at all** — no CKAN source, no BOT report, no NABC entry. That's 385 of 1925
  province×crop combinations (20%) that are unconditionally mock, permanently.
- Upper bound if every upstream source is up simultaneously: ~1232/1925 (64%) combos could
  show a live-anchored current price. Whether the sources are reliably up in production is
  [UNVERIFIED] — not load-tested.

**UI bug found in passing**: `LiveBadge.tsx:20` and `PriceChartPage.tsx:47` show the "live"
pill based on whether the *last global* `/api/prices` fetch succeeded anywhere — not whether
the specific crop/province being viewed has real data. A farmer viewing mangosteen (zero live
coverage, ever) sees "live · updated HH:MM:SS" if e.g. pork data happened to fetch
successfully elsewhere in the same response. Only `PriceMapPage.tsx:70-72,184` checks
correctly per-combo via `LiveData.get(crop, provinceId)`. This directly contradicts the
project's own stated "Data honesty" principle (PRODUCT.md §Product Principles #3) — worth a
real fix regardless of the enterprise question.

## 3. Repo health / security gaps found alongside

- **`npm audit`**: 2 vulnerabilities (1 moderate, 1 high), transitive via `undici` through
  `@vercel/blob`; fix requires a semver-major bump to `@vercel/blob@2.8.0`
  [VERIFIED: command output]. Not in CI at all — `.github/workflows/ci.yml` runs
  `npm ci → npm test → tsc --noEmit → npm run build` only; no audit, no lint, no security
  scan step [VERIFIED: full file read].
- **No Privacy Policy / Terms of Service page exists** anywhere in `src/pages` (8 pages,
  none named Privacy/Terms) [VERIFIED: directory listing]. The app stores LINE `sub`
  identifiers, push subscriptions, and farmer-submitted price reports in Supabase
  (Singapore region). `ReportPage.tsx` has an inline PDPA consent checkbox
  (`i18n.ts:774`, "stored on a server in Singapore") gated only when Supabase is configured
  — that's a checkbox label, not a policy document. For a product handling Thai residents'
  data this is a real PDPA gap, not a nice-to-have.
- **jcodemunch could not index this repo** (not found under the expected GitHub org/repo
  path) — dead-code/dependency-graph/hotspot analysis was not obtainable this session.
  Noted as a tooling gap, not a repo-health finding either way.

## 4. What this means for "enterprise unicorn" framing

Ranked by what actually blocks commercial viability, not by engineering effort:

1. **Data rights (blocking, non-engineering)** — resolve NABC/BOT/TMD data-use terms
   directly with those agencies, or budget for a licensed commercial price-data vendor.
   Nothing else on this list matters if this doesn't clear.
2. **Product truthfulness gap** — 20% of crops are permanently mock-only; the "live" badge
   currently lies for single-crop views. Either close the coverage gap for real, or make the
   UI honestly per-combo (cheap fix, already scoped in §2) before any pitch that implies
   "live pricing" broadly.
3. **PDPA compliance** — add an actual Privacy Policy / ToS, not just a checkbox label,
   before storing any more personal data at scale.
4. **CI security gate** — add `npm audit --audit-level=high` (or similar) to CI; currently
   zero automated dependency-vulnerability gating.
5. Everything else typically listed under "enterprise readiness" — multi-region infra, SSO,
   SLAs, scaling past Vercel Hobby-tier — is real but secondary. Building it before #1–#3 are
   resolved would be optimizing a product that legally/honestly can't ship as pitched.

## Contradictions vs. prior research

- 2026-08-17 research flagged OAE CKAN CC BY-NC as *the* licensing risk. This audit found
  the app doesn't call OAE CKAN at all — the risk moved, it didn't disappear. Updating this
  here rather than editing the prior doc, per its own "don't silently overwrite" convention.

## What was not done

- No web-search/local-RAG tools from the `graxia-research` skill's documented list
  (`notebooklm_*`, `searxng`, `hindsight_*`) exist in this session; this audit used
  `WebSearch`/`WebFetch`/`firecrawl` + direct codebase reads instead, per that skill's own
  stated fallback for missing tools.
- No load testing, no multi-region/SLA analysis, no competitive/market sizing — deliberately
  out of scope this round because the two gating questions above make that work premature.
