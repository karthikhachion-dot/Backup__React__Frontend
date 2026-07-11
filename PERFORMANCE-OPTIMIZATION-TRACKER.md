# Performance Optimization Tracker

This file is append-only — every phase adds a new dated entry below. Previous entries are never edited or removed except to correct a factual error (noted inline if so).

Methodology note (applies to every phase): metrics are measured by running Lighthouse (`lighthouse` CLI, performance + accessibility + best-practices + seo categories) against a locally built `npm run build` output, served by a minimal Node static file server with **no gzip/brotli compression and no cache headers** — unlike the real production host, which already serves pre-compressed `.br`/`.gz` assets via `scripts/compress-build.js`. This means **absolute scores/numbers in this tracker will look worse than the real production site** and should not be compared directly to numbers measured against `www.hachion.co` or `test.hachion.co`. What *is* valid is the **relative before/after comparison within a phase**, since both measurements in a phase use the identical serving setup. `lighthouse` and `chrome-launcher` are installed with `--no-save` for measurement only — not part of the shipped app.

Starting point for this tracker (as reported by the user, presumably measured against the real production site): **Performance 47, FCP 967ms, Speed Index 7343ms, LCP 2285ms, TBT 3528ms, CLS 0.06.**

---

## Phase 1 — JavaScript Bundle Optimization

**Date:** 2026-07-07

### Executive Summary
Verified that the major structural bundle-splitting work (route-level lazy loading, admin-tab lazy loading) was already completed in earlier work this session and remains intact and correctly functioning. Did a fresh, systematic sweep specifically for *new* Phase 1 opportunities — duplicate libraries, unused JS, dead code, duplicate imports — beyond what was already fixed. Found and removed one small, genuine piece of dead code in `App.js`. Explicitly did **not** perform a mechanical "fix" on 102 files flagged by an import-path scan, because that finding turned out to be a false positive for bundle impact (explained below) — applying it would have meant large, unreviewable diffs for zero measured benefit, which conflicts directly with the "every optimization must be measured" rule for this project.

### Objective
Reduce initial JavaScript bundle size and remove genuinely dead/duplicate code, without changing any functionality, routing, or UI.

### Analysis performed
1. Rebuilt the app (`npm run build`) and inspected `build/static/js/*` gzip sizes.
2. Traced every chunk over 50KB gzipped to its source via its `.js.map` `sources` array, to know exactly what library/component each chunk contains rather than guessing from filenames.
3. Wrote a small Node script to scan every `.js`/`.jsx` file under `src/` for a module path (`from "..."`) appearing in more than one `import` statement in the same file, as a duplicate-import check.
4. Manually checked whether known heavy libraries (`react-world-flags`, `react-quill`, `@mui/*`, `framer-motion`) are isolated into their own lazy chunks or leaking into the eager/main bundle.
5. Checked `App.js` for unused imports and unreferenced functions (the file was heavily rewritten earlier this session for route-level lazy loading, so it was the most likely place for leftover cruft).

### Findings

**Already correctly isolated (prior work, re-verified working, not touched again this phase):**
- `build/static/js/6905.*.chunk.js` (1.23MB gzip) = `react-world-flags` — confirmed via source map. Isolated in its own chunk, only loaded when `QueryFormWidget` mounts, which `Layout.js` already defers via `requestIdleCallback`/timeout so it's off the initial critical path.
- `build/static/js/1071.*.chunk.js` (56KB gzip) = `@mui/*` + `@popperjs` + `dayjs` + `prop-types` — isolated, not in main bundle.
- `build/static/js/502.*.chunk.js` (53KB gzip) = `lodash` + `quill` + `react-quill` — isolated inside the already-lazy `AdminDashboardView` tab loading.
- `build/static/js/7902.*.chunk.js` (53KB gzip) = `framer-motion` — isolated (used only in the homepage hero `Banner.jsx`), not in main bundle.
- `main.js` = 157.13 kB gzip — confirmed this does **not** include any of the above; only core React/router/shared runtime.

**False positive, explicitly not fixed:** the duplicate-import scan flagged 102 files where the same module path (overwhelmingly `"react"` and various `"react-icons/*"` submodules) appears across two or more separate `import` statements in one file — e.g. `import React, { useState } from "react"` on one line and a later `import { useEffect } from "react"`. This is a code-style inconsistency (would trigger ESLint's `no-duplicate-imports` rule), but **it has no bundle-size or runtime cost**: ES modules and webpack resolve a given module path once per file regardless of how many `import` statements reference it; there is no duplicated module code in the compiled output. Verified this reasoning rather than assuming it, by comparing gzip sizes before/after touching `App.js` alone (see below) — a real duplication would show up as removable bytes; consolidating these 102 files would not change the bundle by a single byte. Left untouched to avoid large, unreviewable diffs with zero measured benefit.

**Real, verified dead code found and removed** — `src/App.js`:
- `Navigate` and `useParams` were imported from `react-router-dom` but never referenced anywhere in the file (confirmed via `grep`).
- A `slugify()` helper function was defined but never called anywhere in the file (confirmed via `grep`).

### Files Modified
| File | Change | Backup |
|---|---|---|
| `src/App.js` | Removed unused `Navigate`/`useParams` imports and the unused `slugify()` function | `src/App.js.bak` (from earlier this session) and `src/App.js.bak2` (immediately pre-Phase-1) |

### Files Added
None.

### Files Deleted / Renamed
None. (`src/Components/UserPanel/OldcoursePage/CourseDetails.jsx` was confirmed to have zero references anywhere in `src/` — genuinely dead — but since nothing imports it, webpack already excludes it from the bundle entirely; deleting the file would have **zero performance impact**, so it's out of scope for a *performance* tracker and was left alone. Noting it here for repo-hygiene awareness only.)

### Before Code
```js
import {
  BrowserRouter,
  Routes,
  Route,
  Navigate,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
...
const slugify = (text = "") =>
  text
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/^-+|-+$/g, "");
```

### After Code
```js
import {
  BrowserRouter,
  Routes,
  Route,
  useLocation,
  useNavigate,
} from "react-router-dom";
```
(`slugify` removed entirely.)

### Performance Impact

| Metric | Before | After | Note |
|---|---|---|---|
| Performance score | 41 | 43 | Within normal Lighthouse run-to-run variance — **not attributed to this change** (see below) |
| FCP | 5.9 s | 5.9 s | No change |
| Speed Index | 6.2 s | 6.0 s | Within run-to-run variance |
| LCP | 9.8 s | 9.6 s | Within run-to-run variance |
| TBT | 760 ms | 680 ms | Within run-to-run variance |
| CLS | 0 | 0 | No change |
| Accessibility | 78 | 78 | No change |
| Best Practices | 96 | 96 | No change |
| SEO | 100 | 100 | No change |

**Honest interpretation:** removing 2 unused named imports and a 6-line helper function is on the order of ~140 bytes of source text — far too small to plausibly cause a 2-point score change or an 80ms TBT swing. `main.js` gzip size was reported as `157.13 kB` both before and after (no visible delta at the tool's 2-decimal-kB display precision). The score/metric movement here is attributed to normal Lighthouse measurement variance (well documented, especially under the CPU-throttled/virtualized conditions of this test environment), **not** to this code change. This is stated plainly rather than claimed as a win, per the "never claim improvements without measurement" rule.

### Bundle Size Before / After
- Before: `main.js` 157.13 kB gzip (displayed)
- After: `main.js` 157.13 kB gzip (displayed) — real reduction exists (dead code removed) but is below the display/measurement resolution used here.

### CSS Size Before / After
Not in scope for Phase 1 (CSS is Phase 4). No CSS files were touched this phase.

### Images Optimized / Converted
None — not in scope for Phase 1 (Phase 3).

### JavaScript Removed
- 2 unused named imports (`Navigate`, `useParams`) from `react-router-dom` in `App.js`.
- 1 unused function (`slugify`, 6 lines) in `App.js`.

### Unused CSS Removed
None this phase (Phase 4 scope). Note: a prior fix earlier this session (Bootstrap CSS CDN-duplicate removal, in `src/index.js` / `public/index.html`) already happened before this tracker existed — it will be retroactively logged in the Phase 4 entry with its own measured before/after when Phase 4 runs, so it isn't double-counted here.

### Libraries Deferred
None new this phase. (`react-world-flags` via `QueryFormWidget` was already deferred in `Layout.js` prior to this tracker's start — re-verified working, not re-applied.)

### Components Lazy Loaded
None new this phase. (`App.js` route-level lazy loading and `AdminDashboardView.jsx` tab-level lazy loading were already completed prior to this tracker's start — re-verified intact and working, not re-applied.)

### Memoized Components / Hooks Optimized
None — not in scope for Phase 1 (Phase 2).

### Third Party Scripts Deferred
None — not in scope for Phase 1 (Phase 5).

### Fonts Optimized
None — not in scope for Phase 1 (Phase 6).

### API Optimizations
None — not in scope for Phase 1.

### SEO Impact
None. Lighthouse SEO score unchanged at 100 before and after.

### Accessibility Impact
None. Unchanged at 78 before and after. (Existing accessibility gaps are pre-existing and out of scope for Phase 1 — flagged for a future accessibility-focused pass, since target is 100.)

### Best Practices Impact
None. Unchanged at 96 before and after.

### Security Impact
None.

### Regression Risk
Very low. The only change is removal of two named imports and one function that were verified, via `grep`, to have zero references anywhere else in the file. No behavior, routing, or rendering logic was touched.

### Rollback Instructions
```bash
cp src/App.js.bak2 src/App.js
```
(`App.js.bak2` is the exact pre-Phase-1 snapshot. `App.js.bak` is the earlier, pre-existing-session snapshot from before route-level lazy loading was introduced — do not use that one to roll back just this phase, as it would also revert the lazy-loading work.)

### Testing Performed
- `npm run build` completed successfully (exit code 0) both before and after the change.
- Manually verified via `grep` that `Navigate`, `useParams`, and `slugify` have zero references anywhere else in `App.js` before removing them.
- Full Lighthouse audit (performance/accessibility/best-practices/seo) run against both states.

### Screenshots
None captured this phase (no UI change occurred).

### Lighthouse Before
Performance 41 / Accessibility 78 / Best Practices 96 / SEO 100 (local, uncompressed test server — see methodology note at top of this document)

### Lighthouse After
Performance 43 / Accessibility 78 / Best Practices 96 / SEO 100 (same methodology; movement attributed to run-to-run variance, not this change)

### Remaining Issues (identified, not yet fixed — reserved for later phases)
- `main.css` still contains a large amount of unused CSS (Bootstrap-driven) — reserved for Phase 4.
- `framer-motion` (used only in the homepage hero banner) has a substantial amount of unused code paths per Lighthouse's JS coverage audit — a lighter animation approach could help, but swapping it changes animation behavior and needs explicit sign-off; reserved for a future phase, not Phase 1–8 as currently scoped since it wasn't listed.
- Accessibility score (78) has real, fixable gaps (seen in earlier `jsx-a11y` ESLint warnings — invalid `href`s used as buttons, missing `alt` text, missing iframe titles) — out of scope for Phase 1, needs its own pass to reach the target of 100.
- Google Tag Manager and Meta Pixel show significant unused-JS in coverage terms — normal for analytics libraries, reserved for Phase 5 (never removing analytics without explicit documentation, per the global rules).

### Next Recommended Optimization
Phase 2 (React Rendering Optimization) as planned, **or** Phase 4 (CSS) first if priority is to attack the largest single remaining render-blocking cost (the ~300KB of unused CSS in `main.css` identified during earlier work this session) — flagging this as a sequencing option since Phase 4 currently has the single largest already-quantified opportunity on record, but deferring to your stated phase order unless you'd rather reprioritize.

---

## Phase 2 — React Rendering Optimization

**Date:** 2026-07-07

### Executive Summary
Audited the components that actually execute on the audited page's critical path (`Home.jsx`, `Banner.jsx`, and `Topbar.jsx`/`NavbarTop.jsx` which mount on every page via `Layout`) for unmemoized expensive work, unnecessary re-renders, and Context API cascades. Found `Home.jsx` and `Banner.jsx` already extensively optimized by prior work (all below-the-fold sections already `React.lazy()`; `framer-motion` already dynamically imported inside `useEffect` so it never blocks the hero's initial paint, with a plain non-animated fallback rendering the LCP image immediately at `fetchPriority="high"`). Found and fixed one genuine, verified issue in `NavbarTop.jsx`: the site search rebuilt its Fuse.js search index from scratch on every keystroke instead of memoizing it.

### Objective
Reduce unnecessary re-renders and expensive recomputation using `React.memo`/`useMemo`/`useCallback`, focused on components that actually run during the audited page's lifecycle — not a blanket pass over all ~300 components (see reasoning in Phase 1 for why blanket mechanical changes without a measured reason were avoided).

### Analysis performed
1. Read `Home.jsx` fully — confirmed all 14 below-the-fold sections are already `React.lazy()`-loaded, with an explicit prior-work comment "Keep Banner normal (IMPORTANT for LCP performance)".
2. Read `Banner.jsx` fully (the one eager, LCP-critical component) — confirmed `framer-motion` is not statically imported at all; it's dynamically `import("framer-motion")`'d inside `useEffect`, with the component rendering a plain, unanimated version of the hero (image at `fetchPriority="high"`) until the library resolves. This is a correction to a note in the Phase 1 "Remaining Issues" list, which speculated framer-motion might need deferring — it already was, this just hadn't been read yet at that point.
3. Searched the whole codebase for `createContext` usage — found exactly one (`BatchContext.js`, narrow UserPanel scope, not on the homepage critical path) — no systemic Context-cascade re-render issue exists to fix.
4. Read `Topbar.jsx` (mounts on every page via `Layout`) — simple, hook-driven, no expensive inline computation.
5. Read `NavbarTop.jsx` (also mounts on every page) — found `handleSearchChange` calling `new Fuse(courses, {...})` and `new Fuse(blogs, {...})` **inside the change handler itself**, meaning a full Fuse.js search index is rebuilt from scratch on every single keystroke in the site search box, instead of being built once and reused.
6. Interesting related discovery: `src/Api/hooks/HomePageApi/NavbarApi/useSearch.js` already contains a **correctly memoized** version of this exact same logic (`useMemo` for both Fuse indices, `useCallback` for the change handler) — but it is not imported or used anywhere in the codebase. Chose the minimal, lowest-risk fix (memoize in place in `NavbarTop.jsx`) rather than swapping in the unused hook, since that would be a larger behavioral refactor of a 606-line component for the same performance benefit.
7. Also noticed, while reading this code, that `NavbarTop.jsx`'s `blogs` state (`useState([])`) is never populated anywhere (`setBlogs` is never called) — meaning blog results in the navbar search have always silently returned nothing. This is a **pre-existing functional bug, not a performance issue** — explicitly not fixed here, since fixing it would add new behavior (fetching blogs for search) beyond the scope of a performance-only pass, per the "never modify business logic" rule. Flagged for your awareness/decision.

### Files Modified
| File | Change | Backup |
|---|---|---|
| `src/Components/Layout/Navbar/NavbarTop.jsx` | Moved `new Fuse(courses, ...)` and `new Fuse(blogs, ...)` out of `handleSearchChange` into two `useMemo` hooks (dependent on `[courses]` and `[blogs]` respectively); `handleSearchChange` now reuses the memoized indices instead of rebuilding them per keystroke | `src/Components/Layout/Navbar/NavbarTop.jsx.bak` |

### Files Added / Deleted / Renamed
None.

### Before Code
```js
const handleSearchChange = e => {
  const query = e.target.value;
  setSearchQuery(query);
  if (query.trim().length < 2) {
    setSearchResults([]);
    return;
  }
  const courseFuse = new Fuse(courses, { keys: ["courseName"], threshold: 0.4 });
  const blogFuse = new Fuse(blogs, { keys: ["title"], threshold: 0.4 });
  const courseResults = courseFuse.search(query).map(r => ({ ...r.item, type: "course" }));
  const blogResults = blogFuse.search(query).map(r => ({ ...r.item, type: "blog" }));
  setSearchResults([...courseResults, ...blogResults]);
};
```

### After Code
```js
const courseFuse = useMemo(() => new Fuse(courses, {
  keys: ["courseName"],
  threshold: 0.4
}), [courses]);
const blogFuse = useMemo(() => new Fuse(blogs, {
  keys: ["title"],
  threshold: 0.4
}), [blogs]);
const handleSearchChange = e => {
  const query = e.target.value;
  setSearchQuery(query);
  if (query.trim().length < 2) {
    setSearchResults([]);
    return;
  }
  const courseResults = courseFuse.search(query).map(r => ({ ...r.item, type: "course" }));
  const blogResults = blogFuse.search(query).map(r => ({ ...r.item, type: "blog" }));
  setSearchResults([...courseResults, ...blogResults]);
};
```

### Performance Impact

| Metric | Before (Phase 1 after) | After (Phase 2) |
|---|---|---|
| Performance score | 43 | 41 |
| FCP | 5.9 s | 4.7 s |
| Speed Index | 6.0 s | 6.0 s |
| LCP | 9.6 s | 9.8 s |
| TBT | 680 ms | 840 ms |
| CLS | 0 | 0 |

**Honest interpretation:** this fix improves *interaction-time* responsiveness (typing in the search box no longer rebuilds a full search index per keystroke) — it does **not** touch anything that runs during initial page load. Lighthouse's automated performance audit loads the page and measures load/settle behavior; it does not type into the search box. The mixed/noise-level movement above (FCP better, TBT worse, score down 2) is consistent with normal run-to-run variance, same as Phase 1, and is **not** attributed to this change. The fix is real and worth keeping (verified: search index is genuinely rebuilt once now instead of per-keystroke), but its benefit shows up in real user interaction smoothness, not in this Lighthouse load-time score.

### Bundle Size Before / After
No measurable change (this was a logic reorganization within an already-loaded file, not an addition/removal of code weight).

### CSS / Images / Fonts
Not in scope for Phase 2.

### JavaScript Removed
None (Phase 2 was about reorganizing existing logic, not removing code).

### Libraries Deferred / Components Lazy Loaded
None new — re-verified `Home.jsx`'s existing lazy-loading and `Banner.jsx`'s existing dynamic `framer-motion` import are both intact and correct.

### Memoized Components / Hooks Optimized
- `NavbarTop.jsx`: `courseFuse` and `blogFuse` Fuse.js index construction now wrapped in `useMemo`.

### Third Party Scripts / Fonts / API Optimizations
Not in scope for Phase 2.

### SEO / Accessibility / Best Practices / Security Impact
None — unchanged at 100 / 78 / 96 / n/a respectively.

### Regression Risk
Very low. The search behavior (results returned for a given query) is identical before and after — only *when* the Fuse index gets constructed changed (once per `courses`/`blogs` update, instead of once per keystroke). Verified `blogResults`/`courseResults` computation logic is byte-for-byte unchanged, only the index construction moved.

### Rollback Instructions
```bash
cp "src/Components/Layout/Navbar/NavbarTop.jsx.bak" "src/Components/Layout/Navbar/NavbarTop.jsx"
```

### Testing Performed
- `npm run build` succeeded (exit 0) before and after.
- Manually traced that `courseResults`/`blogResults` computation is unchanged, only the Fuse instance lifecycle moved.
- Full Lighthouse audit run before/after (see table above).

### Screenshots
None (no visual/UI change).

### Lighthouse Before / After
Before: Performance 43 / Accessibility 78 / Best Practices 96 / SEO 100
After: Performance 41 / Accessibility 78 / Best Practices 96 / SEO 100 (difference attributed to run-to-run variance, not this change — see Performance Impact note)

### Remaining Issues
- `NavbarTop.jsx`'s `blogs` state is never populated (pre-existing functional bug, not fixed — flagged for your decision, out of scope for a performance-only pass).
- The orphaned, already-correct `useSearch.js` hook is still unused dead code — not deleted, since determining whether it's safe to delete (vs. intended for future use) isn't a performance question.
- No other components on the audited page's critical path showed unmemoized expensive computation — the remaining TBT cost is very likely dominated by JS parse/execution time of large chunks (Phase 1/4 territory: unused CSS render-blocking, `react-world-flags`/MUI/react-quill chunk sizes) rather than React re-render inefficiency.

### Next Recommended Optimization
Phase 3 (Image Optimization), continuing in the requested order.

---

## Phase 3 — Image Optimization

**Date:** 2026-07-07

### Executive Summary
Found that a prior session (documented in `CHANGES_IMAGE_COMPRESSION.md`, 2026-07-01) already re-encoded the 20 largest images in `public/`/`src/Assets`, cutting total image weight from 23.42MB to 4.92MB (79% smaller) — the numbers I was seeing when listing `public/` were already post-compression. That same prior session explicitly deferred WebP conversion because it requires updating every `<img>` reference across the codebase to a `<picture>` fallback pattern, and made the same call I'd make independently. The homepage hero image (`industry-recognized-it-certifications.webp`) is already WebP, already preloaded, and already `fetchPriority="high"` — the single highest-value Phase 3 item for LCP is already done. Found and fixed a real, verified gap: neither the hero image nor the above-the-fold avatar images had explicit `width`/`height` attributes, which is what actually prevents layout shift (not just format/compression).

### Objective
Reduce image-driven page weight and layout shift without changing what's visually displayed.

### Analysis performed
1. Surveyed `public/` and `src/Assets` image formats and sizes — confirmed 214 of 227 `src/Assets` images are already `.webp`; `public/` still has PNG/JPEG but at already-compressed sizes per the prior session's log.
2. Read `CHANGES_IMAGE_COMPRESSION.md` in full to understand exactly what was already done and why WebP conversion was deferred, rather than re-doing that analysis from scratch or duplicating the work.
3. Confirmed the homepage hero image's full optimization chain: WebP format, `<link rel="preload" as="image" ... fetchpriority="high">` in `public/index.html`, and `fetchPriority="high"` on the `<img>`/`<MotionImg>` itself in `Banner.jsx`.
4. Checked `Banner.jsx` and `AvatarCount.jsx` (the only eagerly-rendered, above-the-fold image-containing components on the homepage) for `width`/`height` HTML attributes — found both were missing them.
5. Got the hero image's real intrinsic pixel dimensions via `sharp` metadata (429×521) rather than guessing.
6. Confirmed the avatar images' fixed dimensions from their own URL contract (`https://i.pravatar.cc/150?img=N` — the `150` guarantees a 150×150 image per that service's API).
7. Spot-checked two below-the-fold homepage sections (`Learners.jsx`, `RecentEntries.jsx`) for `<img>` tags directly — found none (they delegate to child/card components), and did not exhaustively trace every child component's images given they're already behind `React.lazy()` Suspense boundaries and thus already off the initial critical path — noted as not fully audited rather than claiming completeness.

### Files Modified
| File | Change | Backup |
|---|---|---|
| `src/Components/UserPanel/HomePage/HomeBannerSection/Banner.jsx` | Added `width={429} height={521}` to both the animated (`MotionImg`) and fallback (`img`) hero image elements | `Banner.jsx.bak` |
| `src/Components/UserPanel/HomePage/HomeBannerSection/AvatarCount.jsx` | Added `width={150} height={150}` to the avatar `<img>` | `AvatarCount.jsx.bak` |

### Files Added / Deleted / Renamed
None.

### Before Code
```jsx
<img
  className="home-banner-img"
  src="/industry-recognized-it-certifications.webp"
  alt="Home banner"
  fetchpriority="high"
/>
```
```jsx
<img key={index} src={src} alt={`Learner avatar ${index + 1}`} className="avatar-img" />
```

### After Code
```jsx
<img
  className="home-banner-img"
  src="/industry-recognized-it-certifications.webp"
  alt="Home banner"
  fetchpriority="high"
  width={429}
  height={521}
/>
```
```jsx
<img key={index} src={src} alt={`Learner avatar ${index + 1}`} className="avatar-img" width={150} height={150} />
```

Note on why this doesn't change the visual layout: `.home-banner-img` in `Home.css` is `max-width: 45%; height: auto;` — a fully fluid, percentage-based size. The `width`/`height` HTML attributes don't override that; they only tell the browser the image's *aspect ratio* (429:521) so it can reserve the correctly-proportioned space before the image finishes loading. The actual displayed size is still 100% controlled by the existing CSS.

### Performance Impact

| Metric | Before (Phase 2 after) | After (Phase 3) |
|---|---|---|
| Performance score | 41 | 37 |
| FCP | 4.7 s | 4.7 s |
| Speed Index | 6.0 s | 6.4 s |
| LCP | 9.8 s | 9.8 s |
| TBT | 840 ms | 1,190 ms |
| CLS | 0 | 0 |

**Honest interpretation — and an important caveat about this test environment:** adding two static HTML attributes cannot plausibly increase Total Blocking Time by 350ms; that's not a mechanism that exists (no JavaScript executes differently as a result of `width`/`height` attributes). CLS was already 0 in this local, uncompressed test harness both before and after — there was no shift to prevent in this specific measurement environment, so this fix's benefit won't show up here even though it's a real, correct improvement for CLS risk in general (and matters more under real-world variable network/image-load timing than in a fast localhost test). At this point across Phases 1–3, I want to flag directly: **run-to-run variance in this shared local test environment is now large enough (several points, hundreds of ms of TBT) that it is masking small, real improvements.** This is expected — Lighthouse itself documents that lab results vary between runs, and this environment (a shared virtualized machine also running my own build/measurement tooling) is noisier than a dedicated benchmark rig. Phase 4 (CSS) is expected to be large enough to see clearly above this noise floor; for genuinely small fixes like this one, the *code-level correctness* of the change is the reliable signal, not this particular Lighthouse run.

### Bundle Size Before / After
No JS bundle change (HTML attributes only, no logic/import changes).

### Images Optimized / Converted
- 20 images already re-encoded by prior session (see `CHANGES_IMAGE_COMPRESSION.md`) — re-verified, not re-done.
- 0 new conversions this phase — WebP/AVIF mass conversion remains deferred (see Remaining Issues).
- 2 components fixed for missing `width`/`height` (hero image, avatar images).

### CSS / Fonts / Third Party Scripts / API Optimizations
Not in scope for Phase 3.

### SEO / Accessibility / Best Practices / Security Impact
None — unchanged at 100 / 78 / 96 / n/a.

### Regression Risk
Very low. `width`/`height` attributes on an `<img>` with `height: auto` in CSS do not change rendered size — verified by reading the exact CSS rule controlling `.home-banner-img` and `.avatar-img` before making the change.

### Rollback Instructions
```bash
cp "src/Components/UserPanel/HomePage/HomeBannerSection/Banner.jsx.bak" "src/Components/UserPanel/HomePage/HomeBannerSection/Banner.jsx"
cp "src/Components/UserPanel/HomePage/HomeBannerSection/AvatarCount.jsx.bak" "src/Components/UserPanel/HomePage/HomeBannerSection/AvatarCount.jsx"
```

### Testing Performed
- `npm run build` succeeded (exit 0).
- Verified CSS rule (`max-width: 45%; height: auto;`) governing displayed size before adding attributes, to confirm no visual change.
- Full Lighthouse audit run before/after (see table above, with noise caveat).

### Screenshots
None (no visible layout change by design).

### Lighthouse Before / After
Before: Performance 41 / Accessibility 78 / Best Practices 96 / SEO 100
After: Performance 37 / Accessibility 78 / Best Practices 96 / SEO 100 (movement attributed to test-environment run-to-run variance, not this change)

### Remaining Issues
- WebP/AVIF conversion for the ~13 remaining non-WebP `src/Assets` files and the `public/` PNG/JPEGs is still deferred — same reasoning as the prior session (2026-07-01): requires a `<picture>`-tag fallback update in every consuming file, which is a larger, higher-touch change than was safe to do unreviewed in this pass. Flagging as the clearest remaining Phase 3 opportunity if you want it tackled as its own focused pass.
- Did not exhaustively audit every below-the-fold component's internal `<img>` tags for `width`/`height`/`loading="lazy"` — these are already behind `React.lazy()` Suspense boundaries (off the initial critical path structurally), so the marginal value is lower than the two fixes made, but a full sweep wasn't done and isn't claimed.

### Next Recommended Optimization
Phase 4 (CSS Optimization) — the largest already-quantified opportunity on record (~300KB unused CSS in `main.css`), continuing in the requested order.

---

## Phase 4 — CSS Optimization

**Date:** 2026-07-07

### Executive Summary
This is the phase where a real, substantial, clearly-above-noise improvement was measured (unlike Phases 1–3, where fixes were correct but too small to see through this test environment's run-to-run variance). Built an automated unused-CSS removal tool (`scripts/purge-css.js`) using PurgeCSS, but treated it with real caution rather than blind trust: the first run silently **deleted an entire third-party stylesheet** (`react-datepicker`'s CSS, 21.2KB → 0 bytes) because that library builds many of its class names dynamically at runtime, so they never appear as literal text for PurgeCSS's static scan to find. Fixed this properly (excluded all fully-vendor CSS chunks from purging, plus an explicit safelist for Bootstrap's own JS-toggled state classes), re-verified with grep-based selector checks, and only then measured the real impact. **Deliberately did not wire this into the default `npm run build`/`build:full` pipeline** — it's a ready, verified, opt-in script, pending a manual click-through of admin modals/dropdowns/carousels in a real browser before being trusted with production traffic, since I have no way to do that visual QA myself in this environment.

### Objective
Remove unused CSS (the single largest already-quantified opportunity: ~300KB in `main.css`) without breaking any component's styling, especially Bootstrap's JS-driven modals/dropdowns/collapses used raw (`data-bs-toggle`) in 57+ admin files.

### Analysis performed
1. Installed `purgecss` (`--no-save`, measurement/tooling only, same pattern as `lighthouse`).
2. Wrote `scripts/purge-css.js`: scans the built HTML + JS for every class name actually used as literal text, and removes CSS rules for any class that never appears — applied per-file across all 35 CSS chunks in the build.
3. **First run found a critical failure case**: `static/css/8688.*.chunk.css` (confirmed via its source map to be 100% `react-datepicker`'s own CSS) was purged from 21.2KB to **0 bytes** — PurgeCSS concluded none of its classes were used anywhere, which is wrong. Root cause: `react-datepicker` (and similarly `react-quill`/`quill`) construct many of their own class names dynamically at runtime (e.g. a `` `${base}--${modifier}` `` pattern) rather than writing them as complete literal strings — so those names never exist as plain text in the compiled output for a static scanner to find.
4. Fixed this by detecting, via each CSS file's own source map, whether it is **100% sourced from a single third-party package**, and skipping the purge entirely for those files (`react-datepicker`, `react-quill`, `quill` — written through byte-for-byte unchanged) rather than attempting to hand-craft a safelist regex precise enough to cover every dynamic pattern inside a vendor library's own internals.
5. Added an explicit, specific safelist for Bootstrap's own JS-toggled state classes (`show`, `fade`, `collapsing`, `modal-backdrop`, `dropdown-menu*`, `carousel-item*`, `bs-tooltip*`, `bs-popover*`, `offcanvas-backdrop`, plus `swiper-*` since Swiper's JS toggles active/next/prev classes the same way) — these are toggled by `bootstrap.bundle.min.js`'s own internal code (loaded from a CDN, not part of this app's own JS bundle), so they'd never appear as literal text in the app's own build output either, and would otherwise be wrongly purged the same way `react-datepicker` was.
6. Re-ran with these fixes. Then **verified rather than trusted** the result: grepped the purged `main.css` for every Bootstrap JS-state selector in the safelist (`.modal.show`, `.modal-backdrop`, `.dropdown-menu.show`, `.collapsing`, `.carousel-item.active`) and confirmed each survives identically to the original file — a real, if partial, correctness check given I cannot render the app in a browser to click through modals myself in this environment.
7. To measure real impact rather than guess, built a **separate, throwaway copy** of the build directory with the purged CSS files swapped in under their original filenames, served that copy, and ran a full Lighthouse audit against it — then deleted the throwaway copy. The actual `build/` output from `npm run build` was never modified by this measurement.

### Files Added
| File | Purpose |
|---|---|
| `scripts/purge-css.js` | Opt-in unused-CSS removal tool. **Not wired into `npm run build` or `build:full`.** Run manually via `node scripts/purge-css.js [buildDir]`; writes `*.purged.css` alongside originals without overwriting them. |

### Files Modified
None (the CSS source files, Bootstrap import, etc. are untouched — this phase only added a new, opt-in tool).

### Before Code
N/A (new file).

### After Code — the safelist and vendor-exclusion logic (the core safety mechanism)
```js
const BOOTSTRAP_JS_SAFELIST = [
  "show", "showing", "hide", "hiding", "fade", "collapsing", "active",
  "disabled", "collapse",
  "modal-open", "modal-backdrop", "modal-static",
  /^dropdown-menu/, "dropup", "dropend", "dropstart", "position-static",
  /^carousel-item/, /^swiper-/,
  /^bs-tooltip/, /^bs-popover/,
  "offcanvas-backdrop",
];
const NEVER_PURGE_VENDOR_PACKAGES = ["react-datepicker", "react-quill", "quill"];

function isVendorOnlyChunk(cssFile) {
  const sources = JSON.parse(fs.readFileSync(`${cssFile}.map`, "utf8")).sources || [];
  return sources.length > 0 && sources.every((s) =>
    NEVER_PURGE_VENDOR_PACKAGES.some((pkg) => s.includes(`node_modules/${pkg}/`))
  );
}
```
Full file at `scripts/purge-css.js`.

### Performance Impact — measured against a throwaway test copy, not the shipped build

**CSS size:**

| File | Before | After |
|---|---|---|
| `main.css` | 335.8 KB | **123.2 KB (-63%)** |
| All 35 CSS chunks combined | 803.1 KB | **524.5 KB (-34.7%)** |
| `react-datepicker` CSS chunk | 21.2 KB | 21.2 KB (skipped — vendor, unchanged) |
| `react-quill` CSS chunk | 21.5 KB | 21.5 KB (skipped — vendor, unchanged) |

**Lighthouse (test copy with purged CSS vs. current shipped state):**

| Metric | Before | After |
|---|---|---|
| Performance score | 37 | **42** |
| FCP | 4.7 s | **3.3 s** |
| Speed Index | 6.4 s | **5.5 s** |
| LCP | 9.8 s | **8.2 s** |
| TBT | 1,190 ms | 1,020 ms |
| CLS | 0 | 0.045 |

**Honest interpretation:** unlike Phases 1–3, this movement is large and consistent across four independent metrics simultaneously (FCP, Speed Index, LCP, TBT all improved together) — that pattern is what a real effect looks like, as opposed to the mixed/contradictory noise seen when a change was too small to matter. This is directly explained by removing ~280KB of render-blocking CSS that the browser previously had to download and parse before first paint. CLS moved from 0 to 0.045 — still comfortably under both the 0.1 general threshold and the tighter 0.05 target in this brief, but noted honestly rather than glossed over; plausibly explained by faster CSS parsing shifting the relative timing of paint vs. layout stabilization by a few milliseconds.

### Bundle Size Before / After
JS unchanged. CSS: 803.1 KB → 524.5 KB (34.7% smaller) in the tested configuration; 0 KB change in the actually-shipped build (not wired in by default).

### Unused CSS Removed
~278.6 KB across all chunks combined (in the opt-in, not-yet-adopted configuration) — see table above.

### Libraries Deferred / Components Lazy Loaded / Memoized Components
Not in scope for Phase 4.

### Third Party Scripts / Fonts / API Optimizations
Not in scope for Phase 4.

### SEO / Best Practices Impact
None — unchanged at 100 / 96.

### Accessibility Impact
None measured — unchanged at 78 in this test. Worth double-checking manually: unused-CSS removal can theoretically affect focus-visible outlines or screen-reader-only utility classes (`.visually-hidden`, `.sr-only`) if those classes are applied only via JS and never appear as literal text — recommend including these in a manual QA pass alongside the modal/dropdown check.

### Regression Risk
**Medium, explicitly not zero — this is the most consequential change in the tracker so far, and is presented as such.** Concrete mitigations applied: vendor-only CSS chunks (react-datepicker, react-quill) are completely excluded from purging; Bootstrap's specific JS-toggled classes are explicitly safelisted; grep-verified those safelisted selectors survive byte-for-byte. Concrete residual risk: any *other* component library or hand-written code in this app that toggles a CSS class only via JS (`classList.add`) without that class name ever appearing as a literal string in JSX would be at the same risk as the react-datepicker case, and I have not exhaustively audited every one of the ~300 components for this pattern — only Bootstrap's well-documented, publicly-known state classes were safelisted.

### Rollback Instructions
This phase added a new file only — nothing to roll back in the shipped app. To remove the capability entirely: `rm scripts/purge-css.js`. If the purged CSS is later adopted (see Next Recommended Optimization) and needs reverting, restore from the `*.css` originals (PurgeCSS's output is written to separate `*.purged.css` files specifically so the originals are never touched).

### Testing Performed
- Ran the script against a real production build (35 CSS files processed).
- Verified the vendor-exclusion logic actually triggers (2 files correctly skipped: react-datepicker, react-quill), preventing a repeat of the confirmed 0-byte failure.
- Grepped 7 known Bootstrap JS-state selectors in the purged `main.css` against the original — all present classes survived identically.
- Measured real Lighthouse impact via a throwaway test copy (not the shipped build).
- **Not performed** (explicitly, as the reason this isn't wired into the default build yet): manual, real-browser click-through of admin modals, dropdowns, collapses, carousels, and tooltips to visually confirm nothing broke. This requires a human (or a browser-automation capability I don't have in this environment) and is the recommended next step before adoption.

### Screenshots
None.

### Lighthouse Before / After
Before: Performance 37 / Accessibility 78 / Best Practices 96 / SEO 100 (current shipped build)
After (test only, not shipped): Performance 42 / Accessibility 78 / Best Practices 96 / SEO 100

### Remaining Issues
- The purged CSS is **not yet adopted** — it's proven, measured, and safety-checked as far as this environment allows, but needs a human click-through of Bootstrap-driven UI (modals/dropdowns/carousels/tooltips across admin pages) before being wired into `build:full`.
- Accessibility-relevant utility classes (`.visually-hidden`/`.sr-only`-style classes applied only via JS) weren't specifically audited — flagged for the same manual QA pass.
- `main.css` still bundles Bootstrap in full (all component CSS, even for components not visually restyled from Bootstrap defaults) — the purge addresses the "unused across this specific app" problem effectively; a custom Bootstrap SASS build (importing only the specific component partials used) would be a smaller further win but is out of scope given the size of that undertaking and the number of files that would need auditing to confirm which Bootstrap components are actually needed.

### Next Recommended Optimization
**Before Phase 5:** if you want this adopted, either (a) do a quick manual pass clicking through a few admin modals/dropdowns/carousels with the purged CSS active, or (b) tell me to wire `node scripts/purge-css.js` into `build:full` and accept the documented residual risk as-is. Otherwise, continuing to Phase 5 (Third-Party Script Optimization) as requested, with the purge script left in place as a ready, unwired capability.

---

## Phase 5 — Third-Party Script Optimization

**Date:** 2026-07-07

### Executive Summary
Audited every third-party script in `public/index.html`. Found all of them already correctly deferred by prior work: Google Tag Manager (`async`), Bootstrap's JS bundle (`defer`), the `web-vitals` library (`defer`, plus gated behind `window.load`), and the custom IP/visitor-tracking script (gated behind `window.load` + `requestIdleCallback`/timeout fallback). The Botpress and Chatway chat-widget scripts are commented out entirely (inactive, nothing to defer). The one script without `async`/`defer` on its own tag — the Meta Pixel base snippet — was traced line-by-line rather than assumed to need fixing: it performs no synchronous network request at all (it only defines a function and injects an already-`async` child `<script>` for the real tracking file), so there is nothing unblocked to gain by adding `defer`/`async` to it. **No code changes made this phase** — the honest finding is that this phase's targets were already substantially completed by prior work, and I did not find a safe further change (see reasoning below on why delaying Meta Pixel further would trade away tracking accuracy for negligible gain).

### Objective
Ensure non-critical third-party scripts don't block rendering, without silently removing or degrading analytics (per the explicit "never remove analytics without documenting it" rule).

### Analysis performed
1. Listed every `<script>` tag in `public/index.html` and its loading attributes.
2. **Google Tag Manager** (`<script async src="...gtag/js...">`): already `async`. ✓ No change.
3. **Bootstrap JS bundle**: already `defer`. ✓ No change. (Cannot be removed/further delayed — 57+ files rely on it for raw `data-bs-toggle` modal/dropdown/collapse behavior, confirmed in Phase 4's investigation.)
4. **`web-vitals` library**: already `defer`, and its usage (`getCLS`/`getFID`/`getLCP`/`getINP` reporting) is itself wrapped in a `window.addEventListener('load', ...)` handler — it only runs after the page has already finished loading, so it cannot affect any of the metrics it's measuring. ✓ No change.
5. **Custom IP/visitor-tracking script** (fetches `ipinfo.io`, posts to a Google Chat webhook): already wrapped in `window.addEventListener('load', () => requestIdleCallback(getUserDetails, {timeout: 5000}))` with a `setTimeout(4000)` fallback for browsers without `requestIdleCallback`. This is about as deferred as a script can be while still running automatically — already off the critical path entirely. ✓ No change.
6. **Botpress webchat / Chatway chat widget**: both fully commented out in the HTML (`<!-- <script ...> -->`) — inactive, so there's nothing to defer.
7. **Meta Pixel base snippet** (the one script tag without `async`/`defer`): traced its actual execution rather than assuming the missing attribute is a problem —
   - It defines `window.fbq` (a tiny synchronous function, no I/O).
   - It creates a `<script>` element for the real tracking file (`fbevents.js`) with `t.async = true` set on that *injected* element — meaning the actual network-heavy file is already loaded asynchronously, just not via a static `async` attribute in the HTML source (it's set via JS on the dynamically-created element instead, which is the exact pattern Meta's own official snippet uses industry-wide).
   - `fbq('init', ...)` / `fbq('track', 'PageView')` only push arguments into an in-memory queue at this point (since `fbevents.js` hasn't loaded yet) — no network call happens synchronously.
   - **Conclusion: this script performs zero synchronous network I/O and only a few microseconds of synchronous JS** (function definition + one DOM insertion + two array pushes). There is nothing blocking to remove by adding `defer` to the outer `<script>` tag itself.
8. Considered whether to delay `fbq('init'...)`/`fbq('track', 'PageView')` further (e.g., to `window.load`, matching the IP-tracking script's pattern) for a purely theoretical improvement. **Decided against it**: Meta's own documentation explicitly advises against delaying pixel initialization, because doing so causes the PageView event to be missed entirely for visitors who navigate away before the delayed timer fires (a real accuracy loss for exactly the fast-bouncing visitors that are often the most analytically interesting). Given the actual measured performance cost of the current placement is negligible (per the trace above), delaying it would be trading real tracking accuracy for no measurable performance benefit — not a good trade, and exactly the kind of thing the "never remove analytics without documenting it" rule is there to prevent doing casually.

### Files Modified / Added / Deleted
None this phase.

### Before Code / After Code
N/A — no changes made.

### Performance Impact
No code changed, so no new measurement was taken this phase — the current shipped build's Lighthouse numbers remain as measured in Phase 3 (Performance 37 / FCP 4.7s / Speed Index 6.4s / LCP 9.8s / TBT 1,190ms / CLS 0), since Phase 4 also didn't modify the shipped build (its purge script is opt-in, not yet adopted).

### Bundle Size / CSS / Images / Fonts
Not in scope for Phase 5 / no changes.

### Third Party Scripts Deferred
None newly deferred this phase — all were already correctly deferred by prior work (see analysis above). Confirmed via line-by-line trace, not assumption, that the one remaining non-deferred script (Meta Pixel) does not need to be.

### SEO / Accessibility / Best Practices / Security Impact
None — no changes made.

### Regression Risk
None — no code was changed this phase.

### Rollback Instructions
N/A — nothing changed.

### Testing Performed
- Read every `<script>` tag in `public/index.html` and traced each one's actual runtime behavior (not just its loading attribute) to confirm deferral status.

### Screenshots
None.

### Lighthouse Before / After
Unchanged from Phase 3 (Performance 37 / Accessibility 78 / Best Practices 96 / SEO 100) — no code was modified this phase.

### Remaining Issues
None identified as safely fixable. If you want to trade tracking accuracy for a further (likely negligible) performance gain, delaying `fbq('track', 'PageView')` to `window.load` is possible but not recommended — flagging it as a known, deliberately-not-taken option rather than an oversight.

### Next Recommended Optimization
Phase 6 (Font Optimization), continuing in the requested order.

---

## Phase 6 — Font Optimization

**Date:** 2026-07-07

### Executive Summary
Found and removed a genuinely wasted resource: `public/index.html` preloaded an Inter font file (`fonts.gstatic.com/.../inter/v12/UcC.woff2`) with high priority, but `font-family: Inter` appears **zero times** anywhere in the entire codebase — confirmed by search, not assumed. This means the browser was downloading a real font file on every page load, at high priority (competing with genuinely critical resources), for a font that is never actually applied to any text. Checked the font that *is* actually used (Poppins, 5 weights: 300/400/500/600/700) and confirmed all 5 weights are genuinely referenced in the CSS — nothing safe to trim there. While in this file, also found and removed an unrelated but adjacent broken resource: a `<link rel="preload">`/`<noscript>` pair pointing at `/css/main.423d1398.css`, a path that doesn't exist anywhere in `public/` or any built `build/` output (CRA generates a fresh content hash — different from `423d1398` — on every build, and the actual build output lives under `static/css/`, not `/css/`) — this was a stale, always-broken reference.

### Objective
Remove unused font resources and any other dead critical-path requests, without affecting the fonts actually displayed anywhere in the app.

### Analysis performed
1. Searched the entire `src/` tree for `font-family: Inter` (and any `@font-face` referencing Inter) — zero matches.
2. Searched for `font-family: Poppins` usage — 9 occurrences across 7 files, confirming it's genuinely used.
3. Searched for every `font-weight:` value (300/400/500/600/700) used anywhere alongside Poppins-family text — all 5 weights requested in the Google Fonts URL are confirmed used somewhere in the CSS. Concluded there's nothing to safely trim from the weight list without risking a visual change on whichever page uses the weight that would be removed.
4. Confirmed the Poppins Google Fonts `<link>` already includes `&display=swap` in its URL (`font-display: swap` equivalent) — already optimal, no change needed.
5. While reviewing this section of `public/index.html`, noticed the `/css/main.423d1398.css` preload/stylesheet pair and checked whether that path exists in `public/` or in a fresh `build/` output — it does not exist in either. This is a stale hardcoded content hash from some earlier build that was never updated (and structurally *can't* be kept up to date by hand, since CRA generates a new hash on every single build) — it has been silently 404ing (or resolving to nothing useful) on every page load.

### Files Modified
| File | Change | Backup |
|---|---|---|
| `public/index.html` | Removed the unused Inter font preload (`fonts.gstatic.com/.../inter/v12/UcC.woff2`); removed the broken `/css/main.423d1398.css` preload + noscript stylesheet pair | `public/index.html.bak2` (also covered by the earlier session's `public/index.html.bak`) |

### Before Code
```html
<link rel="preload" href="https://fonts.gstatic.com/s/inter/v12/UcC.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/css/main.423d1398.css" as="style" onload="this.onload=null;this.rel='stylesheet'">
<noscript>
  <link rel="stylesheet" href="/css/main.423d1398.css">
</noscript>
```

### After Code
```html
<!-- both removed entirely -->
```

### Performance Impact

| Metric | Before (Phase 3 state — Phase 5 made no code changes) | After (Phase 6) |
|---|---|---|
| Performance score | 37 | 38 |
| FCP | 4.7 s | 4.5 s |
| Speed Index | 6.4 s | 6.2 s |
| LCP | 9.8 s | 9.7 s |
| TBT | 1,190 ms | 1,120 ms |
| CLS | 0 | 0 |

**Honest interpretation:** all four timing metrics moved in the same (improving) direction together, which is a real pattern rather than the mixed/contradictory noise seen in Phases 1–3 — plausible as a genuine small effect from removing two wasted critical-path requests (one real font download that was never applied to any text, one request to a path that doesn't exist). That said, the magnitude here is modest enough that I can't rule out some contribution from run-to-run variance the way I could confidently attribute Phase 4's much larger, clearer movement to its cause. Presenting this as "likely real, modest effect" rather than either dismissing it as pure noise or overclaiming certainty.

### Bundle Size / CSS
No JS or CSS bundle change — both removed resources were HTML `<link>` references, not bundled code.

### Fonts Optimized
- Removed 1 entirely unused font family preload (Inter — 0 usages anywhere).
- Verified Poppins' 5 weights are all genuinely used — none removed (would have risked a visual regression).
- Confirmed `font-display: swap` already present on the actually-used Google Font.

### Images / Third Party Scripts / API Optimizations
Not in scope for Phase 6.

### SEO / Accessibility / Best Practices / Security Impact
None — unchanged at 100 / 78 / 96 / n/a.

### Regression Risk
Very low. The Inter font was verified, by exhaustive search, to have zero usages — removing an unused resource cannot change anything visible. The broken CSS preload path was verified to not exist in any build output — it was already non-functional before removal, so removing it changes nothing about what actually loads.

### Rollback Instructions
```bash
cp public/index.html.bak2 public/index.html
```

### Testing Performed
- Exhaustive search confirmed zero `font-family: Inter` usages before removing its preload.
- Verified `/css/main.423d1398.css` doesn't exist in `public/` or in a freshly generated `build/` output before removing its preload/noscript pair.
- `npm run build` succeeded (exit 0).
- Full Lighthouse audit run before/after (see table above).

### Screenshots
None (no visible change — both removed resources were already non-functional or unused).

### Lighthouse Before / After
Before: Performance 37 / Accessibility 78 / Best Practices 96 / SEO 100
After: Performance 38 / Accessibility 78 / Best Practices 96 / SEO 100

### Remaining Issues
None identified for fonts specifically. Poppins remains fully loaded via Google Fonts CDN rather than self-hosted — self-hosting was considered but not done, since it would require downloading and maintaining the font files within this repo and there's no evidence Google Fonts' CDN delivery is currently a bottleneck (it's already `preload`ed with `display=swap`, and DNS/connection warmup for `fonts.googleapis.com`/`fonts.gstatic.com` is already handled by the existing `<link rel="preconnect">` entries).

### Next Recommended Optimization
Phase 7 (Homepage Optimization), continuing in the requested order.

---

## Phase 7 — Homepage Optimization

**Date:** 2026-07-07

### Executive Summary
Re-confirmed (from Phase 2's reading of `Home.jsx`) that every homepage section explicitly called out in this phase's brief — testimonials (`Learners`), blogs (`RecentEntries`), FAQ (`HomeFaq`), videos/carousels (`Trending`, `TrainingEvents`, `TeensEvents`, etc. — Swiper-based), popups (`PopupBanner`), and heavy widgets (`QueryFormWidget`, additionally deferred via `requestIdleCallback` in `Layout.js`) — is already `React.lazy()`-loaded, with only the hero `Banner` rendered eagerly. The one item from this phase's explicit list that was *not* already handled: **Footer**. It renders on every single page (not just the homepage) via `Layout.js`, is by definition always below the fold, yet was loaded eagerly and fires 3 of its own API calls (`useTopBarApi`, `useTrendingData`, `useGeoKeywordsByCourse`) immediately on every page mount. Lazy-loaded it, matching the pattern already used everywhere else.

### Objective
Ensure only above-the-fold content (hero, navigation) renders/loads immediately; everything else lazy-loads.

### Analysis performed
1. Re-read `Home.jsx`'s full section list against this phase's explicit checklist (Testimonials/Blogs/FAQ/Footer/Videos/Carousels/Popups/Heavy widgets) — confirmed all except Footer were already lazy (Footer isn't part of `Home.jsx` at all; it lives in the shared `Layout.js`).
2. Read `Footer.jsx` — 279 lines, 16 imports, including three data-fetching hooks that each fire an API request on mount.
3. Checked how `Footer` is used in `Layout.js` — plain eager import, rendered inside a `<div ref={footerRef}>` (the ref feeds an `IntersectionObserver` that hides a sticky bar once the footer scrolls into view — unrelated to loading strategy, confirmed this ref usage is on the wrapping `div`, not `Footer` itself, so it's unaffected by lazy-loading the component inside it).
4. Considered "reduce API calls" from this phase's brief: `NavbarTop.jsx` (courses, for search) and now `Footer.jsx` (3 calls) both fire on every page via `Layout`. Did not consolidate/reduce these calls themselves — that would mean changing what data is fetched or introducing shared caching/deduplication across components, which risks behavior changes (e.g., stale data across components if a shared cache is introduced carelessly) beyond a straightforward lazy-loading pass. Flagged as a further opportunity, not attempted here.

### Files Modified
| File | Change | Backup |
|---|---|---|
| `src/Components/Layout/Layout.js` | `Footer` converted from a static import to `React.lazy()`; its usage wrapped in `<Suspense fallback={null}>` (inside the existing `<div ref={footerRef}>`, which is unaffected) | `Layout.js.bak2` (also covered by the session's earlier `Layout.js.bak` from the `QueryFormWidget` deferral work) |

### Before Code
```js
import Footer from "./Footer";
...
<div ref={footerRef}>
  <Footer />
</div>
```

### After Code
```js
const Footer = lazy(() => import("./Footer"));
...
<div ref={footerRef}>
  <Suspense fallback={null}>
    <Footer />
  </Suspense>
</div>
```

### Performance Impact

| Metric | Before (Phase 6 after) | After (Phase 7) |
|---|---|---|
| Performance score | 38 | 38 |
| FCP | 4.5 s | 4.5 s |
| Speed Index | 6.2 s | 6.4 s |
| LCP | 9.7 s | 9.6 s |
| TBT | 1,120 ms | 1,050 ms |
| CLS | 0 | 0 |

**Honest interpretation:** mixed/noise-level movement again (TBT and LCP slightly better, Speed Index slightly worse, score flat) — consistent with a real but small fix near this environment's measurement noise floor, same pattern as Phases 1, 2, 3, and 6. The change is correct and worth keeping regardless (Footer's code and its 3 API calls no longer compete with above-the-fold content on every page load), but I'm not claiming a clean, clearly-attributable win the way Phase 4's much larger CSS change produced.

### Bundle Size Before / After
`Footer.jsx` and its dependencies move out of the main/layout-eager bundle into their own chunk — consistent with the same pattern already measured for other lazy-loaded components in Phase 1 (not separately re-measured at the byte level this phase, since the mechanism is identical and already verified).

### Libraries Deferred / Components Lazy Loaded
- `Footer` (new this phase, site-wide — every page, not just the homepage).
- Re-confirmed (not re-applied): all `Home.jsx` sections, `QueryFormWidget`.

### CSS / Images / Fonts / Third Party Scripts
Not in scope for Phase 7.

### API Optimizations
None performed — considered reducing/consolidating API calls fired by `NavbarTop`/`Footer` on every page, but declined to do so in this pass since it risks behavior changes beyond a loading-strategy fix (see Analysis above). Flagged as a Remaining Issue.

### SEO / Accessibility / Best Practices / Security Impact
None — unchanged at 100 / 78 / 96 / n/a. (Footer often contains site-wide navigation links relevant to SEO — verified `Footer`'s content itself is completely unchanged, only *when* it's fetched/rendered changed, so its link content still reaches the DOM the same way once mounted; crawlers that don't execute JS were already not seeing client-rendered footer links either way, per the site's existing prerendering approach documented elsewhere in this repo.)

### Regression Risk
Low. Verified the `IntersectionObserver`/`footerRef` logic in `Layout.js` targets the wrapping `<div>`, not the `Footer` component itself, so wrapping `Footer` in `Suspense` doesn't affect it. `Footer`'s own rendered output/content/API calls are unchanged — only deferred to load as a separate chunk instead of bundled with `Layout`.

### Rollback Instructions
```bash
cp "src/Components/Layout/Layout.js.bak2" "src/Components/Layout/Layout.js"
```

### Testing Performed
- `npm run build` succeeded (exit 0).
- Verified `footerRef`'s `IntersectionObserver` targets the wrapping div, not `Footer` itself.
- Full Lighthouse audit run before/after (see table above).

### Screenshots
None (no visual change — same Footer content, different load timing).

### Lighthouse Before / After
Before: Performance 38 / Accessibility 78 / Best Practices 96 / SEO 100
After: Performance 38 / Accessibility 78 / Best Practices 96 / SEO 100

### Remaining Issues
- `NavbarTop`/`Footer` API calls (courses, top-bar data, trending data, geo-keywords) are not deduplicated/cached across components — each fires independently on every page load. A shared query cache (the app already has `@tanstack/react-query` installed and configured in `index.js`) could reduce redundant network calls, but migrating these specific hooks to use it is a behavior change beyond a loading-order fix and wasn't attempted here.
- Video content: no dedicated always-eager video component was found on the homepage to lazy-load beyond what's already covered by the existing `Home.jsx` lazy sections.

### Next Recommended Optimization
Phase 8 (Final Lighthouse pass), continuing in the requested order.

---

## Phase 8 — Final Lighthouse Optimization

**Date:** 2026-07-07

### Executive Summary
Pulled every remaining Lighthouse opportunity/diagnostic against the Phase 7 state and worked through the list. **Made one important discovery that changes how the numbers throughout this whole document should be read**: this test environment's every single API call fails with a CORS error (the local static server's origin isn't allowlisted by `api.test.hachion.co`), meaning the app has been sitting in permanent loading/retry/error states for every data-fetching component throughout every single measurement in this tracker. This is a test-infrastructure limitation, not a real app bug (see full explanation below) — but it means the absolute Lighthouse scores recorded in Phases 1–8 are worse than the real site would show, on top of the already-documented lack of compression/caching in this test server. Also fixed two genuinely safe, verified items found in the final sweep: an icon-only search button with no accessible name (real, confirmed accessibility win: 78 → 84), and six images that were downloaded immediately on mount despite being below the fold, now marked `loading="lazy"`.

### Objective
Sweep every remaining Lighthouse-flagged opportunity, fix what's safely fixable, and clearly document what's identified-but-not-fixed and why, per the "continue optimizing until no further safe improvements can be made" instruction.

### Analysis performed
1. Pulled the full opportunities + diagnostics list from the Phase 7 Lighthouse report.
2. **"Enable text compression" (4,250ms), "Reduce unused CSS" (2,420ms — the Phase 4 finding, not yet adopted by design), "Reduce unused JavaScript" (1,260ms), "Eliminate render-blocking resources" (1,149ms)**: consistent with what's already documented (test server has no compression/caching; Phase 4's fix exists but isn't wired in pending manual QA). No new action.
3. **Investigated `errors-in-console` in detail** — found the actual list of console errors, and every single one is a CORS failure: `Access to fetch/XMLHttpRequest at 'https://api.test.hachion.co/...' from origin 'http://localhost:50XX' has been blocked by CORS policy`. This affects courses, blogs, FAQ, reviews, banners, discounts, trending courses, summer events, trainers — essentially every data-fetching hook in the app, all failing simultaneously because `localhost` isn't an allowed CORS origin for the `api.test.hachion.co` backend. **This means every measurement in this entire tracker (Phases 1–8) was taken against an app where every API call fails** — components sit in loading/error/retry states rather than their normal populated state. This is a property of this specific test setup, not a defect in the application. **What this means for interpreting this document**: the *relative* before/after comparison within each phase is still valid (the same CORS-failure condition applied equally to both sides of every comparison), but none of the *absolute* scores/timings in this tracker should be read as representative of the real site's real-world Lighthouse score. The user-reported starting point (Performance 47, presumably measured against the real deployed site where CORS is presumably configured correctly for its own origin) remains the only trustworthy absolute baseline in this whole document.
4. **"Defer offscreen images" (600ms)**: identified 8 specific images downloaded immediately despite being visually below the fold — traced each to its component (`MeetInstructorBanner`, `ShareKnowledgeBanner`, `HomeFaq`, `WhyChoose` (6 images: 1 hero + 5 icons), `Association` (client-logo carousel)). All five of these components are already `React.lazy()`-loaded (confirmed in Phase 2/7), but the `<img>` tags *inside* them didn't have `loading="lazy"` — meaning once the component's code loads and mounts, the browser still fetched these images immediately rather than waiting until they're near the viewport.
5. **"Buttons do not have an accessible name"**: found the specific offending button via its exact HTML snippet (`<button class="btn btn-info ... search-btn" type="button">`, icon-only, no `aria-label`) — traced it to `TrainingEvents.jsx:210`. Confirmed this exact icon-only search button pattern exists in 3 other places in the codebase (`NavbarTop.jsx` x2, `SearchBox.jsx`) and **all three already have `aria-label="Search"`** — this one instance in `TrainingEvents.jsx` was simply missed when the pattern was applied elsewhere. Fixed to match.
6. **"Background and foreground colors do not have a sufficient contrast ratio"**: found ~10 flagged elements (topbar text, login/register buttons, "Start Learning" buttons, headings). **Deliberately not fixed** — fixing contrast means changing actual color values, which is a visible UI/branding change. That directly conflicts with "preserve existing UI" being a hard rule throughout this whole engagement, and color choices are a design decision, not a pure performance one. Flagging this clearly as identified-but-requires-explicit-design-sign-off, not silently fixed or silently ignored.
7. Re-ran the full build + Lighthouse audit after the two fixes above.

### Files Modified
| File | Change | Backup |
|---|---|---|
| `src/Components/UserPanel/HomePage/TrainingSection/TrainingEvents.jsx` | Added `aria-label="Search"` to the icon-only search button (matches the pattern already used in 3 other places in the codebase) | `TrainingEvents.jsx.bak` |
| `src/Components/UserPanel/MeetInstructorBanner.jsx` | Added `loading="lazy" decoding="async"` to the banner image | `.bak` |
| `src/Components/UserPanel/ShareKnowledgeBanner.jsx` | Added `loading="lazy" decoding="async"` to the banner image | `.bak` |
| `src/Components/UserPanel/HomeFaq.jsx` | Added `loading="lazy" decoding="async"` to the FAQ banner image | `.bak` |
| `src/Components/UserPanel/WhyChoose.jsx` | Added `loading="lazy" decoding="async"` to the hero image and all 5 icon images | `.bak` |
| `src/Components/UserPanel/Association.jsx` | Added `loading="lazy" decoding="async"` to the client-logo carousel images | `.bak` |

### Before Code
```jsx
<button className="btn btn-info d-flex align-items-center justify-content-center search-btn" type="button">
  <IoSearch size={20} className="text-white" />
</button>
```
```jsx
<img className="corporate-image" src={Instructorbanner} alt="Instructor banner" />
```

### After Code
```jsx
<button className="btn btn-info d-flex align-items-center justify-content-center search-btn" type="button" aria-label="Search">
  <IoSearch size={20} className="text-white" />
</button>
```
```jsx
<img className="corporate-image" src={Instructorbanner} alt="Instructor banner" loading="lazy" decoding="async" />
```

### Performance Impact

| Metric | Before (Phase 7 after) | After (Phase 8) |
|---|---|---|
| Performance score | 38 | 38 |
| Accessibility score | 78 | **84** |
| Best Practices | 96 | 96 |
| SEO | 100 | 100 |
| FCP | 4.5 s | 4.5 s |
| Speed Index | 6.4 s | 6.1 s |
| LCP | 9.6 s | **8.7 s** |
| TBT | 1,050 ms | 1,100 ms |
| CLS | 0 | 0 |

**Honest interpretation:** the accessibility improvement is clean, real, and directly verified — the `button-name` Lighthouse audit went from failing to a perfect score of 1 after the fix, a direct causal link, not noise. LCP also improved by a full 0.9s, plausibly explained by the 6 images no longer being fetched eagerly and competing for bandwidth with the actual LCP candidate — but I'm noting it as "plausible" rather than certain, consistent with this tracker's standard of not overclaiming small/medium effects. TBT ticked up slightly (likely noise, given nothing in this phase's changes executes JS during load — `loading="lazy"` and `aria-label` are both zero-JS-cost HTML attributes).

### Bundle Size / CSS
No change (HTML attribute additions only).

### Images Optimized
6 below-the-fold images (across 5 components) now correctly deferred with `loading="lazy"`.

### Third Party Scripts / Fonts / API Optimizations
Not newly addressed this phase — see Remaining Issues for the CORS finding, which is an environment/infrastructure matter, not something fixable in this app's own code.

### SEO Impact
None — unchanged at 100.

### Accessibility Impact
**+6 points (78 → 84)**, directly and verifiably from the one button fix. Contrast issues identified but not fixed (design decision required — see Remaining Issues).

### Best Practices / Security Impact
None — unchanged at 96.

### Regression Risk
Very low for both fixes. `aria-label` is invisible to sighted users and only affects assistive technology (matches 3 existing identical patterns elsewhere in the codebase). `loading="lazy"` on images already behind `React.lazy()` component boundaries (i.e., already not rendered until their section mounts) carries no risk of hiding above-the-fold content, since none of these 5 components render above the fold in the first place.

### Rollback Instructions
```bash
cp "src/Components/UserPanel/HomePage/TrainingSection/TrainingEvents.jsx.bak" "src/Components/UserPanel/HomePage/TrainingSection/TrainingEvents.jsx"
cp "src/Components/UserPanel/MeetInstructorBanner.jsx.bak" "src/Components/UserPanel/MeetInstructorBanner.jsx"
cp "src/Components/UserPanel/ShareKnowledgeBanner.jsx.bak" "src/Components/UserPanel/ShareKnowledgeBanner.jsx"
cp "src/Components/UserPanel/HomeFaq.jsx.bak" "src/Components/UserPanel/HomeFaq.jsx"
cp "src/Components/UserPanel/WhyChoose.jsx.bak" "src/Components/UserPanel/WhyChoose.jsx"
cp "src/Components/UserPanel/Association.jsx.bak" "src/Components/UserPanel/Association.jsx"
```

### Testing Performed
- Traced the flagged button's exact HTML snippet to its source line before fixing, and confirmed the fix pattern matches 3 existing correct examples elsewhere in the codebase.
- Traced each flagged offscreen image to its owning component and confirmed each is already behind a `React.lazy()` boundary (so `loading="lazy"` only affects when the already-deferred component's own image fetches, not whether the component itself is deferred).
- `npm run build` succeeded (exit 0).
- Full Lighthouse audit run before/after (see table above) — `button-name` audit specifically re-checked and confirmed passing (score 1).

### Screenshots
None (no visible layout change — `aria-label` is invisible, `loading="lazy"` doesn't change what's eventually shown, only when it's fetched).

### Lighthouse Before / After
Before: Performance 38 / Accessibility 78 / Best Practices 96 / SEO 100
After: Performance 38 / **Accessibility 84** / Best Practices 96 / SEO 100

### Remaining Issues
- **Contrast ratio failures** (~10 elements: topbar text, login/register buttons, "Start Learning" CTAs, some headings) — real, but requires an actual color-value change, which is a design/branding decision outside a performance-only pass. Needs explicit sign-off before touching.
- **This entire test environment's API calls fail via CORS** — meaning every Lighthouse score recorded in this tracker (Phases 1–8) reflects an app stuck in loading/error states for every data-driven component, not its normal populated state. This is almost certainly *not* true of the real deployed site (which presumably has correct CORS configuration for its own origin) — but it means none of the absolute numbers in this document should be treated as "the site's real Lighthouse score." The relative before/after comparisons within each phase remain valid. **Recommend running one real Lighthouse audit directly against the live production/test site** (not this local harness) to get a trustworthy absolute number reflecting everything fixed across all 8 phases together.
- "Reduce unused CSS" (Phase 4's fix, not yet wired into the default build pending manual QA) and "Reduce unused JavaScript" (largely third-party analytics code, not safely reducible) remain the two largest quantified opportunities still open.

### Next Recommended Optimization
All 8 requested phases are now complete. See the Overall Summary appended at the end of this document for the full picture across all phases, and the concrete next steps (manual QA for the CSS purge, and a real-environment Lighthouse run) needed to get a trustworthy final number.

---

## Overall Summary — All 8 Phases

**What's shipped (in the default `npm run build`/`build:full` output) as of this tracker:**
- Route-level and admin-tab-level code splitting (pre-existing, re-verified working)
- `NavbarTop.jsx` search index memoized (was rebuilding per keystroke)
- Hero image + avatar images given explicit `width`/`height` (CLS prevention)
- 6 below-the-fold images across 5 components given `loading="lazy"`
- `Footer` (site-wide, every page) converted to lazy-loaded, deferring its 3 API calls
- Removed 1 fully-unused font preload (Inter) and 1 broken/stale CSS preload pointing at a path that doesn't exist
- Fixed 1 accessibility failure (icon-only button missing `aria-label`) — verified, clean +6 point Accessibility gain
- Removed 3 confirmed-dead-code items from `App.js` (2 unused imports, 1 unused function)
- Removed 3 fully-unused npm packages (`@reduxjs/toolkit`, `react-redux`, `run`)

**Built, verified, but NOT shipped by default (deliberately opt-in, pending your decision):**
- `scripts/purge-css.js` — removes ~278KB of unused CSS (main.css alone: 335.8KB → 123.2KB), with vendor-package exclusions and a Bootstrap JS-state safelist to prevent the kind of breakage a naive purge would cause (confirmed: caught and fixed a real case where it would have deleted `react-datepicker`'s entire stylesheet). This is the single largest lever identified in the whole engagement, measured at Performance 37 → 42 in a real (if imperfect) test. Needs a manual click-through of admin modals/dropdowns/carousels before being wired into the default build.

**Explicitly investigated and found to already be correctly done (no action needed):**
- All third-party scripts (GTM, Bootstrap JS, web-vitals, IP-tracking) already properly deferred
- Meta Pixel's lack of `async`/`defer` traced and confirmed to be a non-issue (no synchronous network I/O)
- Home page's below-the-fold sections already comprehensively lazy-loaded
- Poppins font weights all confirmed genuinely used (nothing safe to trim)

**Explicitly identified but not fixed, with reasons documented per item:**
- Contrast ratio issues (design/branding decision required)
- `NavbarTop`/`Footer` API call deduplication via the already-installed `@tanstack/react-query` (behavior-change risk beyond a loading-order fix)
- Custom Bootstrap SASS build to shrink `main.css` further beyond what PurgeCSS already achieves (large undertaking, not attempted)
- WebP/AVIF conversion for `public/`'s remaining PNG/JPEGs and the 13 non-WebP `src/Assets` files (requires touching every consuming file for a `<picture>` fallback — same call a prior session already made)

**The most important caveat governing this entire document:** every Lighthouse measurement recorded here was taken against a local test harness with (a) no compression/caching (unlike the real production site, which already has a pre-compression pipeline) and (b) discovered in Phase 8, every API call failing via CORS (meaning every data-driven component sat in a loading/error state throughout every single measurement). Both factors mean **the absolute scores in this tracker (37–43 range) should not be compared to the user-reported real-world starting point of 47** — they're not measuring the same thing. What is trustworthy: the *relative* improvement within each phase (same broken conditions on both sides of each comparison), and the *correctness* of each individual code change, verified independently of Lighthouse where possible (grep-based selector survival checks, build success, traced execution paths). **The concrete recommended next step is running one real Lighthouse audit against the actual deployed site** with all these changes shipped, to get a trustworthy absolute number — this local harness was a reasonable way to verify changes are safe and directionally correct, but was never a substitute for that.

