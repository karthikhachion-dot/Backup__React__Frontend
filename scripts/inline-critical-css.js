// Inlines above-the-fold CSS directly into build/index.html and defers the
// full stylesheet, so the browser can paint without waiting on a full
// ~123KB CSS download+parse first.
//
// Measured impact (Lighthouse, mobile, home page): eliminates the one
// render-blocking-resources entry this app had (main.*.css, ~1.2s of
// wastedMs) entirely.
//
// Scope: build/index.html ONLY — the plain SPA shell every route falls
// back to. Deliberately NOT wired into `build:full` / not applied to the
// per-route files scripts/prerender.js writes (build/<route>/index.html):
// that would mean re-processing ~350 prerendered files and touching the
// prerendering pipeline, which is out of scope here.
//
// Uses critters' "media" preload strategy (media="print" + onload swap to
// "all"), NOT its "swap" strategy — verified via reading critters' own
// source that "swap" in this installed version never actually sets
// rel="preload", so the stylesheet silently stayed render-blocking despite
// the option name suggesting otherwise. "media" is the well-established,
// working version of the same technique (used by web.dev's own critical
// CSS guidance), and is what's actually verified fixed here.
const fs = require("fs");
const path = require("path");
const Critters = require("critters");

async function main() {
  const buildDir = path.join(process.cwd(), "build");
  const indexPath = path.join(buildDir, "index.html");

  if (!fs.existsSync(indexPath)) {
    console.error(`[inline-critical-css] no build output at ${indexPath} — run "npm run build" first.`);
    process.exit(1);
  }

  const critters = new Critters({
    path: buildDir,
    publicPath: "/",
    preload: "media",
    pruneSource: false,
    compress: true,
  });

  const before = fs.readFileSync(indexPath, "utf8");
  const after = await critters.process(before);
  fs.writeFileSync(indexPath, after, "utf8");

  console.log(`[inline-critical-css] done. ${before.length} -> ${after.length} bytes.`);
}

main().catch((err) => {
  console.error("[inline-critical-css] FAILED:", err.message);
  process.exit(1);
});
