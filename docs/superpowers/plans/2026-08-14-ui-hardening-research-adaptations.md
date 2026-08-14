# Harvest Trend UI Hardening and Research Adaptations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Harvest Trend more professional and convenient by adapting evidence-backed interaction patterns from the supplied UI references while preserving the Warm orchard ledger theme, zero-dependency architecture, and truthful product behavior.

**Architecture:** Keep `HTML page → assets/app.js → page-local inline script → assets/styles.css`. Add a small presentation-only UI state helper to `assets/app.js`, additive token-based CSS at the stylesheet end, and page-local adapters. Correct shared engine/live-data defects only when deterministic tests cover them. No React, Tailwind, component runtime, build step, or global event bus.

**Tech Stack:** Vanilla HTML/CSS/JS; Node >=18; Node built-in test runner; Vercel-style serverless JS APIs; no new runtime dependency.

## Global Constraints

- Preserve all existing theme tokens/colors/fonts and the Warm orchard ledger visual world.
- Preserve factual copy and data-honesty labels; do not invent LINE credentials, live prices, testimonials, or a production domain.
- Keep mobile-first behavior, Thai/English i18n, localStorage keys/schema, PWA behavior, and existing routes.
- Use native button/link/input/select/form/details semantics; no hover-only or pointer-only critical action.
- New interactive targets must be at least 44x44 CSS px or have an equivalent hit-area extension; keep at least 8px separation.
- Every async action must expose busy/disabled/error recovery state and must not announce success before the operation succeeds.
- Respect prefers-reduced-motion; no new gradient, shimmer, magnetic, WebGL, glow-heavy, or decorative continuous animation.
- No external source code is copied; license caveats are recorded in `UX-RESEARCH.md`.

---

### Task 1: Baseline guardrails and research record

**Files:** Create `UX-RESEARCH.md`; modify `PRODUCT.md` platform value only.

**Acceptance:** `PRODUCT.md` has bare value `web` directly under `## Platform`; explanatory PWA text remains below it. Research file contains official URLs, observations, license caveats, code evidence, rejected patterns, and non-goals. No code or token changes.

**Steps:**
- [ ] Normalize the platform field.
- [ ] Add the research record supplied by the coordinator.
- [ ] Run `git diff --check` and assert the platform line.
- [ ] Commit `docs: record UI research and normalize product platform schema`.

---

### Task 2: Shared UI state and deterministic contract

**Files:** Modify `assets/app.js` shared helpers/model/sharing/LiveData; modify `api/line-webhook.js` for engine parity; append additive rules to `assets/styles.css`; create `tests/ui-contract.test.js`.

**Interfaces produced:**

```js
UI.setButtonState(button, 'idle' | 'busy' | 'success' | 'error')
UI.scrollTo(element)
currentModelWeek(date = new Date())
SIGNAL_WEIGHTS // { momentum: 0.40, supply: 0.25, harvest: 0.20, weather: 0.15 }
```

**Acceptance:**
- `store.set` returns true only after successful write and false on storage failure; keys/schema stay unchanged.
- `UI.setButtonState` sets `data-ui-state`, disables only while busy, sets `aria-busy`, restores prior disabled state, and preserves label width.
- CSS covers idle/hover/active/focus/disabled/busy/success/error with existing tokens; motion obeys reduced-motion.
- `UI.scrollTo` uses auto under reduced motion and smooth otherwise.
- `currentModelWeek` returns deterministic 1–52 week; web/API use the same algorithm.
- `recommend` uses exact normalized 40/25/20/15 weights; web/LINE use the same score mapping and grade-independent noise seed.
- Live refresh treats an empty price list as no live selection, preserves server snapshot timestamp, removes stale source chips, and has a bounded client timeout.

**Tests:** `tests/ui-contract.test.js` uses only `node:test`, `vm`, and stubs. It must cover:

```js
assert.equal(typeof context.UI.setButtonState, 'function');
assert.equal(context.currentModelWeek(new Date('2026-08-14T00:00:00Z')) >= 1, true);
assert.deepEqual(context.SIGNAL_WEIGHTS, { momentum: 0.4, supply: 0.25, harvest: 0.2, weather: 0.15 });
assert.equal(context.recommend({ momSt: 'up', supSt: 'easing', harvSt: 'yes', wxSt: 'dry' }).rec, 'recover');
assert.equal(context.recommend({ momSt: 'down', supSt: 'peak', harvSt: 'no', wxSt: 'wet' }).rec, 'sell');
```

**Steps:**
- [ ] Add failing contract tests and verify the missing behavior.
- [ ] Implement the minimal helper/CSS.
- [ ] Implement model-week/weight/seed parity and LiveData timeout/provenance handling.
- [ ] Run `node --test tests/ui-contract.test.js tests/prices.test.js tests/line-bot.test.js`, `node --check assets/app.js`, `node --check api/line-webhook.js`, and `git diff --check`.
- [ ] Commit `feat(ui): add truthful shared interaction state contract`.

---

### Task 3: Home picker, verdict, share, and GPS

**Files:** Modify `rutun-price.html`; modify `assets/app.js` only for shared adapter if required; extend `tests/ui-contract.test.js`.

**Acceptance:** region/crop buttons expose `aria-pressed`; watch exposes `aria-pressed` and never reports save/remove if storage fails; GPS uses busy state and restores on every outcome; verdict scroll uses `UI.scrollTo`; share text includes selection, verdict, price, date, live/estimate provenance, disclaimer, and `?prov=<id>&crop=<id>` URL; two-tap flow/theme unchanged.

**Steps:**
- [ ] Add failing selection/share/GPS assertions.
- [ ] Add ARIA/state adapters and busy restoration.
- [ ] Hydrate URL parameters before localStorage fallback without changing keys.
- [ ] Run tests/syntax checks and commit `feat(home): make picker and share actions stateful and deep-linkable`.

---

### Task 4: Chart semantics, source visibility, and controls

**Files:** Modify `price-chart.html`; modify shared adapter only if required; extend `tests/ui-contract.test.js`.

**Acceptance:** one `<h1>` and valid hierarchy; grade buttons retain `aria-pressed`; native selects remain native; chart has keyboard-accessible point labels or an explicitly labeled accessible table alternative; CSV/share use button state and truthful completion; selected price always shows source/estimate state with stale source removed; labels use current model week.

**Steps:**
- [ ] Add heading/accessibility/source/action-state assertions.
- [ ] Add semantic labels/focus handling or explicit table summary without changing chart colors.
- [ ] Wire truthful share/CSV/source states.
- [ ] Run full tests/syntax checks and commit `feat(chart): expose truthful data state and keyboard-friendly controls`.

---

### Task 5: Report and watchlist safety/convenience

**Files:** Modify `report.html`, `watch.html`, and additive `assets/styles.css`; extend `tests/ui-contract.test.js`.

**Acceptance:** one `<h1>` each; report notes render through text nodes and never parse user HTML; report errors are field-associated and preserve input; save feedback requires successful storage; watch items use native open + separate remove controls (no clickable outer span); invalid entries do not suppress empty state; source/estimate state is visible; actions are 44px.

**Steps:**
- [ ] Add failing tests for escaped notes, native controls, empty filtering, and storage failure.
- [ ] Replace report user-note interpolation with DOM/textContent construction.
- [ ] Rebuild watch items with native controls and safe delegation.
- [ ] Add hit areas/status semantics; run full tests/syntax checks.
- [ ] Commit `fix(data): harden report input and watchlist interactions`.

---

### Task 6: LINE demo truth and async interaction

**Files:** Modify `line.html`, minimal bilingual truth strings in `assets/app.js`, and additive `assets/styles.css`; extend `tests/ui-contract.test.js`; preserve existing LINE tests.

**Acceptance:** one `<h1>`; send/quick replies lock during request, expose busy state, prevent concurrent sends, restore on success/failure; static/localhost/API failure shows truthful no-backend path with retry; status is `aria-live`; QR/ID stays gated or visibly unverified unless a verified credential is supplied.

**Steps:**
- [ ] Add failing concurrency/status assertions.
- [ ] Add request lock, retry, and state restoration.
- [ ] Gate unverified QR/ID without theme change.
- [ ] Run full tests/syntax checks and commit `fix(line): make demo states truthful and non-duplicating`.

---

### Task 7: Live API cache and offline behavior

**Files:** Modify `api/prices.js`, `sw.js`; modify `vercel.json` only if a tested evidence-backed rewrite is possible; extend `tests/prices.test.js`.

**Acceptance:** API refreshes after `CACHE_TTL`; stale snapshots are not returned forever; `updated` is snapshot time; existing parser behavior and 51 baseline checks remain; `line.html` is in offline core cache; no unverified URL/domain is added. If root routing is blocked by missing production contract, record that instead of inventing a rewrite.

**Steps:**
- [ ] Add deterministic cache-clock test with stubbed time/upstream loader.
- [ ] Implement in-flight refresh/TTL behavior with minimal change.
- [ ] Add `line.html` to service-worker core and bump cache version.
- [ ] Run API tests/syntax checks and commit `fix(data): refresh live snapshots and preserve provenance time`.

---

### Task 8: Cross-page review and final verification

**Files:** none planned; fix only reviewed defects.

**Acceptance:** all pages/assets return HTTP 200 locally; no syntax/console errors in static smoke checks; keyboard path covers header/picker/chart/forms/watch/chat; reduced-motion path has no new smooth/continuous motion; no token/font/copy drift, dependency additions, copied source, or unsupported claims; tests/syntax/diff/detector pass.

**Steps:**
- [ ] Run spec-compliance review subagent on the complete diff.
- [ ] Fix gaps and repeat until approved.
- [ ] Run code-quality review subagent; fix and repeat until approved.
- [ ] Run final verification and report evidence, deviations, and explicit unverified items.
