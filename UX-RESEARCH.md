# Harvest Trend UX/UI Deep Research

Research date: 2026-08-14
External source access date: 2026-08-14
Scope: professional button/interaction patterns and convenience improvements for the existing vanilla HTML/CSS/JS PWA.

## Evidence policy

- External evidence is limited to official component pages and official repository/license pages in the source maps below. Each map records the page title, URL, and claim/evidence retained.
- Source claims are separated from product interpretation and decisions. No accessibility, licensing, or production-readiness claim is inferred when the official source does not show it.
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

Accessed: 2026-08-14

**Source mapping — observed/documented evidence**

| Page title / official URL | Claim/evidence retained |
| --- | --- |
| [Button — coss ui](https://coss.com/ui/docs/components/button) | The API reference documents variants, sizes, and a `loading` prop; loading adds a spinner and `data-loading`, forces native `disabled`, sets `aria-disabled="true"`, and visually hides rather than unmounts content to preserve width. |
| [Combobox — coss ui](https://coss.com/ui/docs/components/combobox) | The page documents an input plus predefined items, single/multiple selection, auto-highlight, clear and trigger controls, empty results, grouped items, and visible-label examples. |
| [Toast — coss ui](https://coss.com/ui/docs/components/toast) | The page documents stacked and anchored notifications, status types including loading/success/error/info/warning, stable-id upsert/deduplication, promise transitions, and an action example with Undo. |
| [Drawer — coss ui](https://coss.com/ui/docs/components/drawer) | The page documents edge positions/swipe direction, a scrollable panel, close/footer actions, and mobile-menu/responsive-dialog examples. |
| [LICENSING.md — coss/coss](https://github.com/cosscom/coss/blob/main/LICENSING.md) | The license page records a mixed approach: AGPLv3.0 as the repository default, with `apps/origin/` and `apps/ui/` retaining their original licenses. File-level applicability must be checked before reuse. |

**Observed/documented.** The official pages document explicit control states, search/empty-state structure, anchored/status feedback, and mobile panel composition as listed in the map. The license page does not provide blanket permission for every repository path.

**Interpretation/fit.** These are useful conceptual patterns for truthful busy/disabled/error feedback, grouped search, empty results, anchored notices, and mobile task panels. They do not require adopting COSS components or visual tokens.

**Decision.** Adapt the semantics in a small vanilla helper and page-local markup; preserve the existing theme and architecture. Do not add the COSS runtime or copy source. Treat the mixed license as source-specific and retain the notice/applicability check.

### React Bits

Accessed: 2026-08-14

> React Bits component routes return the shared site title `React Bits - Animated UI Components For React`; the component names below are the visible page titles used for source mapping.

**Source mapping — observed/documented evidence**

| Page title / official URL | Claim/evidence retained |
| --- | --- |
| [Specular Button — React Bits](https://reactbits.dev/components/specular-button) | The official page/source presents a Specular Button with disabled, active, and focus-visible states and a WebGL/OGL-dependent visual treatment. No general accessibility conformance is claimed. |
| [Option Wheel — React Bits](https://reactbits.dev/components/option-wheel) | The official page/source presents an option-wheel selector with listbox/option semantics, arrow-key movement, pointer dragging, and snapping between choices. |
| [Pill Nav — React Bits](https://reactbits.dev/components/pill-nav) | The official page/source presents pill-shaped navigation with an active item and a mobile adaptation. |
| [Stepper — React Bits](https://reactbits.dev/components/stepper) | The official page/source presents active, completed, and inactive step states. |
| [LICENSE.md — react-bits](https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md) | The license page states MIT + Commons Clause terms: use in an application/website/product is permitted with notice retention, while selling, sublicensing, or redistributing the components themselves is restricted. |

**Observed/documented.** Only the component behavior and licensing language shown by the official pages/source are retained above; the page demos are not treated as a WCAG guarantee or as a requirement for Harvest.

**Interpretation/fit.** Active/current-page and selected/completed vocabulary can clarify Harvest navigation and future progress states. Wheel/drag selection, WebGL/OGL effects, hover/pointer dependence, JSX, and the demo visual defaults do not fit the mobile-first vanilla product.

**Decision.** Keep only the state vocabulary as conceptual input. Reject wheel/drag selection and pointer-only critical actions; do not add WebGL/OGL, React/Tailwind, or copied source. Preserve the existing Warm orchard ledger tokens.

### Magic UI

Accessed: 2026-08-14

**Source mapping — observed/documented evidence**

| Page title / official URL | Claim/evidence retained |
| --- | --- |
| [Shimmer Button — React Components & Templates](https://magicui.design/docs/components/shimmer-button) | The official page describes a light traveling around the button perimeter and documents configurable shimmer color, size, radius, duration, and background in a React/Tailwind component. |
| [LICENSE.md — magicui](https://github.com/magicuidesign/magicui/blob/main/LICENSE.md) | The repository license page states the MIT license and requires the copyright and permission notices in copies or substantial portions. |

**Observed/documented.** The page documents a perimeter shimmer effect and its props; the repository page documents MIT notice retention. No claim is made that shimmer improves Harvest task completion.

**Interpretation/fit.** A continuous perimeter effect competes with the product's restrained, data-led hierarchy and is not needed for a truthful action state.

**Decision.** Do not add shimmer, rainbow, animated-border, ripple-on-every-tap, or attention-pulse effects. If feedback is needed, use immediate brief press feedback with existing tokens; do not copy the component implementation.

### Aceternity UI

Accessed: 2026-08-14

**Source mapping — observed/documented evidence**

| Page title / official URL | Claim/evidence retained |
| --- | --- |
| [Stateful Button — Aceternity UI](https://ui.aceternity.com/components/stateful-button) | The official page describes a button that shows loading after click and success after completion; its `onClick` accepts a synchronous or async handler, and standard `disabled` is documented. |
| [Magnetic Button — Aceternity UI](https://ui.aceternity.com/components/magnetic-button) | The official page describes a button that drifts toward the cursor on hover and springs back, with `strength` and `maxDistance` controls. |
| [Licence — Aceternity UI Pro](https://ui.aceternity.com/licence) | The license page grants use of an “Item” for end products but prohibits redistribution of the item/source files and marketplace/template derivatives; it also says third-party components may have different terms. The Aceternity licensing applies to items covered by its license; applicability to the free Stateful Button and Magnetic Button pages is unconfirmed. |

**Observed/documented.** The official Stateful Button page documents loading → success around an async handler, the Magnetic Button page documents cursor-following behavior, and the license page documents scoped permissions and restrictions as mapped above.

**Interpretation/fit.** The async state sequence is a useful interaction model for native controls. Cursor-following motion is pointer-dependent and does not serve the two-tap farmer workflow. The license page cannot be treated as proof that the free component pages are covered.

**Decision.** Use only the conceptual sequence native loading → confirmed result → truthful error/retry. Do not copy Aceternity source or add its runtime; reject magnetic, gradient-border, 3D/glow, and animation-first patterns. Keep the free-page licensing status explicitly unconfirmed.

## Finding severity rubric

- **P1 = major / truth / security / task-impact.** Use for a material product-truth error, data/security sink, core-task blocker, or issue likely to cause harmful or materially misleading action.
- **P2 = minor / workaround.** Use for a contained usability, accessibility, consistency, or deployment issue with a viable workaround and no material truth/security/core-task impact.

## Confirmed current-code findings

- P1 provenance: `assets/app.js:753-768` treats an empty valid `prices` array as live; `assets/app.js:834-846` only inserts source beside `.rec-card`/`.chart-box`, so chart/watch provenance can be absent or stale.
- P1 live cache: `api/prices.js:258-262` returns stale cache forever after TTL; `api/prices.js:323-330` reports a fresh timestamp instead of snapshot time.
- P1 recommendation truth: UI advertises 40/25/20/15 at `price-chart.html:238-243`, while engines score `2/1.5/.5/.5` (`assets/app.js:571-581`, `api/line-webhook.js:184-190`).
- P1 model clock/parity: web uses fixed week 32 at `assets/app.js:501-536`; LINE uses fixed week 32 and grade-dependent random seed at `api/line-webhook.js:18,140-153`.
- P1 share context: `assets/app.js:593-619` shares no source/date/disclaimer/deep-link selection.
- P1 storage truth: `assets/app.js:25-27` swallows localStorage failures; callers still report success.
- P2 semantics: secondary pages start with `<h2>` (`report.html:107-109`, `watch.html:107-112`, `price-chart.html:112-114`, `line.html:94-103`); watch items are clickable `<span>` (`watch.html:152-162`).
- P1 data/security sink: the report user note is interpolated into `innerHTML` at `report.html:178-182`; this is a confirmed untrusted-data HTML sink, not merely a semantic issue.
- P2 async UI: GPS already disables its button and reports denial/no-fix/failure outcomes (`rutun-price.html:392-425`); chat already renders a typing state and failure message (`line.html:324-346`). Confirmed gaps are missing `aria-busy`, consistently enforced request locking (chat can overlap), actionable retry, and complete restoration semantics across success/failure paths.
- P2 touch — watch: the watch delete control is explicitly `22px × 22px` at `assets/styles.css:387-390`.
- P2 touch — report: `.rep-del` has `6px` padding but no explicit minimum hit-area size at `assets/styles.css:375-378`; this is separate from the watch control's fixed 22px size. Mobile region chips are `40px` at `assets/styles.css:423-438`.
- P1 product truth: LINE ID/QR is hard-coded at `line.html:197-231` while `PRODUCT.md` records credentials/QR as unverified.
- P2 deployment: no `index.html`; `sw.js:3-16` omits `line.html`; production absolute URL is undecided.

Baseline evidence: `node --test` passed 2 suites/51 checks; `node --check` passed for app/API files; Browser Use doctor found Chrome but no active CDP daemon, so no browser visual claim is made.

## Ordered adaptation plan

Current status: **Task 1 platform normalization is complete. Next step: Task 2 shared contract.**

1. **Task 1 — baseline guardrails and research record: complete.** `PRODUCT.md` has the bare `web` platform value, and this record now contains dated official source mappings, evidence boundaries, the P1/P2 rubric, confirmed findings, and rejected patterns.
2. **Task 2 — shared UI state and deterministic contract: next.** Add no-dependency UI contract tests and a shared presentation helper: native button states, 44px hit areas, `aria-busy`, reduced-motion scroll, storage write result, and model/recommendation invariants.
3. Correct model clock, declared weights, web/LINE seed parity, live response truth/provenance, and API cache timestamp/TTL; preserve simulated/live labels.
4. Harden home/chart: selection ARIA state, truthful GPS/share/CSV states, deep links, source labels, keyboard-reachable chart data, and `<h1>` hierarchy.
5. Harden report/watch: native open/remove controls, text-node rendering, inline errors, persistence feedback, source labels, and 44px targets.
6. Harden LINE demo without inventing credentials: async send lock/retry, static-server fallback, status live region, and visibly gated/unverified QR.
7. Add root/offline/SEO fixes only where evidence permits; do not invent domain/credentials.
8. Run per-task spec/code-quality reviews, full tests, syntax checks, detector, static-server, and reduced-motion/keyboard smoke checks.

## Rejected patterns/non-goals

No theme/token/font/copy-world change; no React/Tailwind/component runtime/build/new dependency; no external source reuse without verified license/notice; no real LINE credential activation or official-price claim; no domain invention; no gradient/shimmer/magnetic/WebGL/pointer-only effect.
