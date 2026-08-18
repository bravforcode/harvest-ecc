# Production Hardening · Harvest Trend (รู้ทันราคา)

2026-08-17 — follows the deep-research recommendations (see
`docs/research/2026-08-17-features-deep-research.md` §3 P0). Everything here is
free on Vercel Hobby + Supabase Free.

## Already shipped in code (this round)

| Item | Where | What it does |
|---|---|---|
| LINE webhook signature | `api/line-webhook.js` `verifySignature()` | HMAC-SHA256 over the raw body with `x-line-signature` — rejects forged requests |
| RLS hardening | `supabase/migrations/20260817060000_rls_hardening.sql` | `FORCE ROW LEVEL SECURITY` on all 4 tables (closes the owner-bypass hole) + policy-column indexes |
| CI | `.github/workflows/ci.yml` | `npm test` + `tsc --noEmit` + production build on push/PR |
| Real weather (TMD) | `api/weather.js` + `src/lib/weather.ts` | env-gated proxy, demo creds work out of the box, labels the 4th signal "จริงจาก TMD" |
| NABC farmgate prices | `api/nabc.js` → merged into `api/prices.js` | weekly national farmgate for 16 crops, `prov:'*'` fallback entries |
| Offline report outbox | `src/lib/outbox.ts` + `sw.ts` | IndexedDB queue + Background Sync + manual retry — no silent report loss in dead zones |
| Push hygiene | `sw.ts` | `pushsubscriptionchange` re-subscribe relay + soft opt-in nudge on /watch |

## 1. RLS — apply the migration

Run `supabase/migrations/20260817060000_rls_hardening.sql` in the Supabase
Dashboard → SQL Editor (idempotent, safe to re-run). It FORCEs RLS on
`price_reports`, `push_subs`, `watchlists`, `analytics_events` and adds the
policy-column index on `price_reports(user_id)`.

> Service-role API calls still work after FORCE RLS — the service role has
> BYPASSRLS. Only the *table owner* loses the implicit bypass, which is exactly
> the hole we're closing.

## 2. Rate limiting — Vercel WAF (dashboard, ~2 min)

Vercel Hobby includes 1 free WAF rule + 1M requests/mo:

1. Vercel Dashboard → your project → **Firewall / WAF**.
2. Create a rule: **Rate Limiting**.
3. Path: `/api/line-webhook` and `/api/push` → limit **10 req/min/IP** (LINE
   webhooks and push registrations never need more).
4. Action: **Block** (or Challenge). Leave `/api/prices`, `/api/weather`,
   `/api/track` open — they're cached and GET-only.

## 3. Error monitoring — Sentry (free tier, optional)

Sentry's free tier covers 5K errors/mo — enough for this traffic. (Do NOT use
Highlight.io — it shut down 2026-02-28.)

1. Create a project at sentry.io (React + Node options).
2. Add `SENTRY_DSN` to Vercel env (serverless functions + the client via
   `VITE_SENTRY_DSN` if you want browser errors).
3. Wrap the serverless handlers you care about with `Sentry.captureException`
   in a try/catch — `api/prices.js`, `api/weather.js`, `api/line-webhook.js`
   already surface errors as JSON; Sentry just adds the log.

## 4. Verify the hardening locally

```bash
npm test                 # all suites incl. nabc + weather parsers
npx tsc --noEmit         # typecheck
npm run build            # production build (CI does this too)
```

## Deploy ordering (footgun — read this)

If a **migration was added after your last deploy**, apply it in Supabase
BEFORE deploying new code that selects/updates those columns — otherwise
PostgREST errors on the unknown column and the endpoint silently degrades
(e.g. `/api/push-check` returns `{sent:0, checked:0}`). Migrations to run
before the next deploy:

- `20260817030000_push_subs_periodic.sql` (last_sent_at)
- `20260817040000_push_subs_re_alert_cap.sql` (re_alert_count)
- `20260817050000_push_subs_re_alert_interval.sql` (re_alert_interval)
- `20260817060000_rls_hardening.sql` (FORCE RLS + index)

All are idempotent — re-running is harmless.
