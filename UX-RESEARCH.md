# Harvest Trend UX/UI Deep Research

Date: 2026-08-14
Scope: professional button/interaction patterns and convenience improvements for the existing vanilla HTML/CSS/JS PWA.

## Evidence policy

- External evidence came from official documentation or repository/license pages listed below.
- Product evidence came from baseline commit `93b4ff5`, fresh source inspection, tests, and syntax checks.
- No external component source, CSS, dependency, font, or asset is copied.
- Patterns must fit Thai farmers, mobile-first use, local/offline fallback, data honesty, zero runtime dependencies, and the unchanged Warm orchard ledger theme.

## Product constraints

- Platform: mobile-first web/PWA, static HTML/CSS/JS, no runtime dependencies/build step.
- Primary job: province → crop → plain-language verdict in two taps.
- Simulated estimates must remain visibly distinct from official/live values.
- Binding visual world: cream ground, paper panels, forest ink, harvest gold, clay, existing Thai font stack, SVG stroke grammar, and tokens in `assets/styles.css:8-25`.
- Existing focus/reduced-motion conventions remain canonical.

## External source findings

### COSS UI

Sources: https://coss.com/ui/docs/components/button, https://coss.com/ui/docs/components/combobox, https://coss.com/ui/docs/components/toast, https://coss.com/ui/docs/components/drawer, https://github.com/cosscom/coss/blob/main/LICENSING.md

Official docs show button variants/sizes, native disabled/loading behavior, `aria-disabled`, `data-loading`, preserved label width; combobox filtering, grouped results, auto-highlight, clear action, empty results, visible labels; toast loading/success/error/warning/info, anchored feedback, promise transitions, stable-id deduplication/upsert, Undo; and drawer close, scrolling, footer actions, mobile panel, responsive menus.

Adaptation: a small vanilla button state helper; truthful busy/disabled/error feedback; grouped search/empty-state principles; no library or copied source. The licensing page says repository default AGPLv3 and `apps/ui/` MIT; no COSS source is copied.

### React Bits

Sources: https://reactbits.dev/components/specular-button, https://reactbits.dev/components/option-wheel, https://reactbits.dev/components/pill-nav, https://reactbits.dev/components/stepper, https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md

Official docs/source show disabled/active/focus-visible button states; Option Wheel listbox/option semantics, keyboard arrows, pointer drag, snapping; Pill Nav active navigation and mobile adaptation; Stepper active/completed/inactive states. Inspected caveats: WebGL/OGL in Specular, focus/touch risk and curved scanning in Option Wheel, hover-dependent Pill Nav behavior, and purple/non-native Stepper defaults.

Adaptation: active/current-page hierarchy and selected/completed vocabulary only. Reject wheel/drag selection, purple tokens, JSX, hover-only behavior, and pointer-only critical actions. License page displays MIT + Commons Clause; no source is copied.

### Magic UI

Sources: https://magicui.design/docs/components/shimmer-button, https://github.com/magicuidesign/magicui/blob/main/LICENSE.md

Official docs show a perimeter shimmer with configurable speed/size/color/radius and a React/Tailwind implementation; repository license page shows MIT terms requiring notice retention. Adaptation: only immediate brief press feedback. Reject shimmer, rainbow, animated borders, ripples on every tap, and attention pulses.

### Aceternity UI

Sources: https://ui.aceternity.com/components/stateful-button, https://ui.aceternity.com/components/magnetic-button, https://ui.aceternity.com/licence

Official docs show Stateful Button click → loading → success with async `onClick`; Magnetic Button is pointer-following; catalog emphasizes gradient/moving-border effects. License permits end products but prohibits redistribution of source files and marketplace/template derivatives; third-party licenses may differ. Adaptation: plain native loading → confirmed result → truthful error/retry. Reject magnetic, gradient-border, 3D/glow, and animation-first patterns. No source is copied.

## Confirmed current-code findings

- P1 provenance: `assets/app.js:753-768` treats an empty valid `prices` array as live; `assets/app.js:834-846` only inserts source beside `.rec-card`/`.chart-box`, so chart/watch provenance can be absent or stale.
- P1 live cache: `api/prices.js:258-262` returns stale cache forever after TTL; `api/prices.js:323-330` reports a fresh timestamp instead of snapshot time.
- P1 recommendation truth: UI advertises 40/25/20/15 at `price-chart.html:238-243`, while engines score `2/1.5/.5/.5` (`assets/app.js:571-581`, `api/line-webhook.js:184-190`).
- P1 model clock/parity: web uses fixed week 32 at `assets/app.js:501-536`; LINE uses fixed week 32 and grade-dependent random seed at `api/line-webhook.js:18,140-153`.
- P1 share context: `assets/app.js:593-619` shares no source/date/disclaimer/deep-link selection.
- P1 storage truth: `assets/app.js:25-27` swallows localStorage failures; callers still report success.
- P1/P2 semantics: secondary pages start with `<h2>` (`report.html:107-109`, `watch.html:107-112`, `price-chart.html:112-114`, `line.html:94-103`); watch items are clickable `<span>` (`watch.html:152-162`); report notes are interpolated into `innerHTML` (`report.html:178-182`).
- P2 async UI: GPS/chat/LINE actions lack complete busy/error states (`rutun-price.html:386-419`, `line.html:324-346`); chart interaction is pointer/tap-oriented (`price-chart.html:366-409`).
- P2 touch: delete controls are 22px/padding-only (`assets/styles.css:374-390`); mobile region chips are 40px (`assets/styles.css:423-438`).
- P1 product truth: LINE ID/QR is hard-coded at `line.html:197-231` while `PRODUCT.md` records credentials/QR as unverified.
- P2 deployment: no `index.html`; `sw.js:3-16` omits `line.html`; production absolute URL is undecided.

Baseline evidence: `node --test` passed 2 suites/51 checks; `node --check` passed for app/API files; Browser Use doctor found Chrome but no active CDP daemon, so no browser visual claim is made.

## Ordered adaptation plan

1. Normalize `PRODUCT.md` platform to bare `web`.
2. Add no-dependency UI contract tests and a shared presentation helper: native button states, 44px hit areas, `aria-busy`, reduced-motion scroll, storage write result, and model/recommendation invariants.
3. Correct model clock, declared weights, web/LINE seed parity, live response truth/provenance, and API cache timestamp/TTL; preserve simulated/live labels.
4. Harden home/chart: selection ARIA state, truthful GPS/share/CSV states, deep links, source labels, keyboard-reachable chart data, and `<h1>` hierarchy.
5. Harden report/watch: native open/remove controls, text-node rendering, inline errors, persistence feedback, source labels, and 44px targets.
6. Harden LINE demo without inventing credentials: async send lock/retry, static-server fallback, status live region, and visibly gated/unverified QR.
7. Add root/offline/SEO fixes only where evidence permits; do not invent domain/credentials.
8. Run per-task spec/code-quality reviews, full tests, syntax checks, detector, static-server, and reduced-motion/keyboard smoke checks.

## Rejected patterns/non-goals

No theme/token/font/copy-world change; no React/Tailwind/component runtime/build/new dependency; no external source reuse without verified license/notice; no real LINE credential activation or official-price claim; no domain invention; no gradient/shimmer/magnetic/WebGL/pointer-only effect.
