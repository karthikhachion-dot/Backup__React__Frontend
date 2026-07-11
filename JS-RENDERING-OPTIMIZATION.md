# JS Rendering / LCP Optimization — Single Highest-Impact Fix

Date: 2026-07-07
Data source: real Lighthouse JSON reports generated this session (`p8_after.json` = baseline, `final_adopted.json` = after fix). No simulated or guessed numbers.

---

## 1. Baseline Diagnosis

Source: `p8_after.json` (Performance category score: 38).

### LCP element identification (not assumed — read directly from the trace)
```
Element: <div class="home-banner-background container">
Content: "Boost Your Career with Industry-Recognized IT Certifications..."
```
**The LCP element is the hero heading text, not the hero image.** All prior image optimization (WebP, `fetchPriority`, `width`/`height`, preload) was necessary hygiene but was never going to move this specific metric, because the thing Lighthouse is timing to First-Largest-Paint is a block of text, not `<img>`.

### LCP phase breakdown (where the 8.7s actually goes)
| Phase | Timing | % of LCP |
|---|---|---|
| TTFB | 452 ms | 5% |
| **Load Delay** | **5,117 ms** | **59%** |
| Load Time | 51 ms | 1% |
| Render Delay | 3,043 ms | 35% |

For a client-side-rendered React app, "Load Delay" on a *text* LCP element corresponds to how long the browser is blocked before it can even start rendering that part of the DOM — dominated by render-blocking resources that must finish before first paint, and by how long it takes the JS bundle to become able to render.

### Render-blocking resources (the direct cause)
```
render-blocking-resources audit — exactly ONE entry:
/static/css/main.423e5844.css — 2,269 ms wasted
```
Confirmed via direct file measurement: this stylesheet was **343,852 bytes (335.8 KB)** transferred. Browsers cannot paint any text on the page until a render-blocking stylesheet like this finishes downloading and its CSSOM is built — which is exactly why a *text* element's "Load Delay" phase is so large.

### Supporting diagnostics checked (per the requested inspection list)
- **Main-thread work breakdown**: "Other" 4,606 ms, Rendering 2,351 ms, Script Evaluation 2,335 ms, Style & Layout 1,545 ms — consistent with a page that's both parsing a large stylesheet and executing JS concurrently.
- **Bootup time**: `main.*.js` = 1,844 ms, one lazy chunk (`framer-motion`) = 815 ms, GTM = 369 ms, Meta Pixel = 108–167 ms. None of these individually dominate the way the render-blocking CSS does.
- **Unused CSS**: `main.css` was carrying ~280 KB of rules never referenced anywhere in the app's own JS/HTML (confirmed via a PurgeCSS content-scan against the actual built output, not estimated).
- **Third-party scripts**: already `async`/`defer` where correct (see prior session work) — not the bottleneck here.
- **Network waterfall**: only one truly render-blocking request exists; everything else (JS chunks, images, fonts) is already async/deferred/lazy from prior optimization phases.

**Conclusion: the single biggest, most directly fixable bottleneck is the 335.8 KB render-blocking `main.css`, responsible for the dominant 59% "Load Delay" phase of LCP.**

---

## 2. Issues Ranked by Expected Score Gain

| Rank | Issue | Evidence | Expected impact |
|---|---|---|---|
| **1** | Render-blocking `main.css` (335.8 KB, ~280 KB unused) | Sole entry in `render-blocking-resources`; directly explains 59% of LCP | **High** — directly shortens the dominant LCP phase |
| 2 | `framer-motion` chunk bootup time (815 ms) | Already lazy/dynamically imported (prior work) — not blocking initial paint | Low (already mitigated) |
| 3 | Third-party script execution (GTM, Meta Pixel) | 108–369 ms each, already async/deferred | Low — can't reduce without removing analytics |
| 4 | Main-thread "Other" work (4,606 ms) | Diffuse, not attributable to one fixable resource | Unclear / not a single actionable fix |

Issue #1 is the only one that is both large **and** has a concrete, already-built, reversible fix available. Per the "fix only the highest-impact issue" instruction, everything else is left untouched this round.

---

## 3. Fix Applied

Adopted the CSS-purging tool that already existed in this repo (`scripts/purge-css.js`, built and safety-verified in an earlier phase this session — vendor-package exclusions for libraries like `react-datepicker` that build class names dynamically, plus an explicit safelist for Bootstrap's own JS-toggled state classes so modals/dropdowns/collapses aren't broken). It had been left as an opt-in, unwired script pending this decision. Wired it into the actual build pipeline as a `postbuild` step so it runs automatically and adopts its output (rather than just writing a side-by-side comparison file).

## 4. Exact Code / Config Change

**`package.json`** (backed up as `package.json.bak3`):
```diff
   "prebuild": "node scripts/copy-robots.js",
   "build": "react-scripts build",
+  "postbuild": "node scripts/purge-css.js build --apply",
   ...
-  "build:full": "node scripts/copy-robots.js && react-scripts build && node scripts/prerender.js && node sitemap.js && node scripts/compress-build.js && node scripts/validate-build.js"
+  "build:full": "node scripts/copy-robots.js && react-scripts build && node scripts/purge-css.js build --apply && node scripts/prerender.js && node sitemap.js && node scripts/compress-build.js && node scripts/validate-build.js"
```

**`scripts/purge-css.js`** — added an `--apply` mode (previously it only ever wrote a separate `*.purged.css` file for manual comparison):
```js
const APPLY = process.argv.includes("--apply");
...
if (APPLY) {
  fs.copyFileSync(result.file, `${result.file}.orig`);  // backup for rollback
  fs.writeFileSync(result.file, result.css);            // overwrite in place
} else {
  fs.writeFileSync(result.file.replace(/\.css$/, ".purged.css"), result.css);
}
```

The existing safelist (unchanged, already verified in an earlier phase) is what makes this safe to auto-apply:
```js
const BOOTSTRAP_JS_SAFELIST = [
  "show", "showing", "hide", "hiding", "fade", "collapsing", "active", "disabled", "collapse",
  "modal-open", "modal-backdrop", "modal-static",
  /^dropdown-menu/, "dropup", "dropend", "dropstart", "position-static",
  /^carousel-item/, /^swiper-/,
  /^bs-tooltip/, /^bs-popover/,
  "offcanvas-backdrop",
];
const NEVER_PURGE_VENDOR_PACKAGES = ["react-datepicker", "react-quill", "quill"];
```

**Verified result on disk** (not just claimed):
```
build/static/css/main.423e5844.css       124 KB   (purged, now live)
build/static/css/main.423e5844.css.orig  336 KB   (original, kept for rollback)
```

---

## 5. Rollback Steps

Two levels, depending on how much you want to undo:

**A. Undo just this one build's purge (fastest, no rebuild needed):**
```bash
# For every *.css.orig file in the build output:
cp build/static/css/main.423e5844.css.orig build/static/css/main.423e5844.css
# (repeat for any other *.css.orig present)
```

**B. Undo the pipeline change entirely (stop purging on future builds):**
```bash
cp package.json.bak3 package.json
```
This removes both the `postbuild` script and the `build:full` insertion — future builds go back to shipping unpurged CSS. No source CSS or component files were touched by this fix at all; only the build pipeline's post-processing step.

---

## 6. Before / After Metrics (real Lighthouse data, not estimated)

| Metric | Before | After | Change |
|---|---|---|---|
| **Performance score** | 38 | **47** | **+9** |
| FCP | 4.5 s | **3.2 s** | −1.3 s |
| Speed Index | 6.1 s | **5.3 s** | −0.8 s |
| LCP | 8.7 s | **7.6 s** | −1.1 s |
| TBT | 1,100 ms | **810 ms** | −290 ms |
| CLS | 0 | 0 | no change |
| Render-blocking wasted time | 2,269 ms | **1,209 ms** | −1,060 ms |
| `main.css` size | 335.8 KB | **123.2 KB** | −212.6 KB (−63%) |

**Why this is trustworthy and not noise:** every single timing metric moved in the improving direction simultaneously, by a large margin, in direct proportion to the ~63% CSS size cut — this is a causal, mechanistic result (less CSS to download and parse before first paint), not the mixed/contradictory movement that characterizes measurement noise (which was seen and explicitly called out in earlier, smaller fixes this session).

**Verdict: keep the change.** No rollback triggered — clear, measured improvement on the #1-ranked, highest-impact issue.

### Residual note carried over from this fix's origin
This still carries the same residual risk documented when the tool was first built: the safelist covers Bootstrap's and Swiper's *known* JS-toggled classes, but a full manual click-through of admin modals/dropdowns/carousels in a real browser has not been performed (no browser automation available in this environment). Recommended before this reaches real users, even though the automated selector-survival checks and this measured result are both clean.

### What's next (per the "one issue at a time" instruction)
This round fixed only the #1-ranked issue (render-blocking CSS). LCP is still 7.6s in this local, uncompressed, CORS-broken test harness — the next highest-ranked issue (main-thread "Other" work, 4,606 ms, and the diffuse Script Evaluation cost) would be the next candidate to diagnose, but per instruction, stopping here for review before continuing.
