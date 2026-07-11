// Removes unused CSS rules from the build output using PurgeCSS, based on
// scanning the actual built HTML/JS for which class names are really used.
//
// NOT wired into `npm run build` / `build:full` by default — this is an
// opt-in step. Reason: Bootstrap's JS (bootstrap.bundle.min.js, loaded from
// a CDN — not part of this app's own JS bundle) toggles a small, specific
// set of state classes (.show, .fade, .collapsing, etc.) programmatically
// via classList.add/remove for every modal/dropdown/collapse/carousel in
// the app. Those class names never appear as literal text anywhere in this
// app's own built JS/HTML (they only exist inside the separate vendor JS
// file), so a naive PurgeCSS run — which only trusts what it can find as
// literal text in the content it's given — would delete them and silently
// break every Bootstrap modal/dropdown/collapse/carousel/tooltip/toast in
// the app (57+ files use raw data-bs-toggle markup for these). The
// BOOTSTRAP_JS_SAFELIST below is the antidote: it's a short, specific,
// documented list of exactly those classes, not a broad prefix wildcard —
// a wildcard broad enough to be "safe" would end up keeping most of
// Bootstrap's utility classes anyway, defeating the purpose. Everything
// else (the hundreds of individually-small, mostly-unused utility classes
// like specific spacing/breakpoint combinations) is handled correctly by
// PurgeCSS's own content scan: kept if used, dropped if not.
//
// Usage: node scripts/purge-css.js [buildDir] [--apply]
//   (buildDir default: build)
//   Without --apply: writes *.purged.css alongside originals, touches nothing
//   live. With --apply: backs up each original to *.css.orig (rollback: copy
//   it back over the .css file) and overwrites the original filename in
//   place with the purged content, so the existing HTML <link> tags (which
//   reference the original hashed filename) pick it up with no other change.

const fs = require("fs");
const path = require("path");
const { PurgeCSS } = require("purgecss");

const buildDir = path.resolve(process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : "build");
const APPLY = process.argv.includes("--apply");

const BOOTSTRAP_JS_SAFELIST = [
  // Generic state classes toggled by nearly every Bootstrap JS component
  "show", "showing", "hide", "hiding", "fade", "collapsing", "active",
  "disabled", "collapse",
  // Modal
  "modal-open", "modal-backdrop", "modal-static",
  // Dropdown
  /^dropdown-menu/, "dropup", "dropend", "dropstart", "position-static",
  // Carousel (Bootstrap's own, plus Swiper uses similar -active/-next/-prev
  // suffixes toggled by its own JS the same way — same risk, same fix)
  /^carousel-item/, /^swiper-/,
  // Tooltip / Popover
  /^bs-tooltip/, /^bs-popover/,
  // Offcanvas
  "offcanvas-backdrop",
];

// Third-party component libraries known to build a meaningful share of
// their own class names dynamically at runtime (e.g. react-datepicker's
// `` `react-datepicker__day--${modifier}` `` pattern) rather than as
// literal strings in their source — meaning those class names never
// appear as plain text anywhere in the built JS for PurgeCSS's static
// content scan to find, so it wrongly deletes the whole stylesheet as
// "unused" (confirmed: react-datepicker's CSS chunk purged to 0 bytes on
// the first run of this script). Any CSS chunk whose source map shows it
// is ENTIRELY sourced from one of these packages is left completely
// untouched instead of being purged.
const NEVER_PURGE_VENDOR_PACKAGES = ["react-datepicker", "react-quill", "quill"];

function isVendorOnlyChunk(cssFile) {
  const mapFile = `${cssFile}.map`;
  if (!fs.existsSync(mapFile)) return false;
  let sources;
  try {
    sources = JSON.parse(fs.readFileSync(mapFile, "utf8")).sources || [];
  } catch {
    return false;
  }
  if (sources.length === 0) return false;
  return sources.every((s) =>
    NEVER_PURGE_VENDOR_PACKAGES.some((pkg) => s.includes(`node_modules/${pkg}/`))
  );
}

async function main() {
  const cssDir = path.join(buildDir, "static", "css");
  const jsDir = path.join(buildDir, "static", "js");
  if (!fs.existsSync(cssDir)) {
    console.error(`[purge-css] no build output at ${cssDir} — run "npm run build" first.`);
    process.exit(1);
  }

  const toPosix = (p) => p.split(path.sep).join("/");
  const allCssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith(".css")).map((f) => path.join(cssDir, f));
  const skipped = allCssFiles.filter(isVendorOnlyChunk);
  const toPurge = allCssFiles.filter((f) => !skipped.includes(f));

  const results = toPurge.length
    ? await new PurgeCSS().purge({
        content: [
          toPosix(path.join(buildDir, "**/*.html")),
          toPosix(path.join(jsDir, "**/*.js")),
        ],
        css: toPurge.map(toPosix),
        safelist: BOOTSTRAP_JS_SAFELIST,
        defaultExtractor: (content) => content.match(/[\w-/:%.]+(?<!:)/g) || [],
      })
    : [];

  let totalBefore = 0;
  let totalAfter = 0;
  console.log("File".padEnd(45), "Before".padStart(10), "After".padStart(10), "Saved");
  for (const result of results) {
    const before = fs.statSync(result.file).size;
    const after = Buffer.byteLength(result.css, "utf8");
    totalBefore += before;
    totalAfter += after;
    if (APPLY) {
      fs.copyFileSync(result.file, `${result.file}.orig`);
      fs.writeFileSync(result.file, result.css);
    } else {
      fs.writeFileSync(result.file.replace(/\.css$/, ".purged.css"), result.css);
    }
    const pct = before > 0 ? (100 * (1 - after / before)).toFixed(0) : 0;
    console.log(
      path.relative(buildDir, result.file).padEnd(45),
      `${(before / 1024).toFixed(1)}KB`.padStart(10),
      `${(after / 1024).toFixed(1)}KB`.padStart(10),
      `-${pct}%`
    );
  }
  for (const file of skipped) {
    const size = fs.statSync(file).size;
    totalBefore += size;
    totalAfter += size;
    console.log(path.relative(buildDir, file).padEnd(45), `${(size / 1024).toFixed(1)}KB`.padStart(10), `${(size / 1024).toFixed(1)}KB`.padStart(10), "SKIPPED (vendor)");
  }
  console.log();
  console.log(`Total: ${(totalBefore / 1024).toFixed(1)}KB -> ${(totalAfter / 1024).toFixed(1)}KB (${(100 * (1 - totalAfter / totalBefore)).toFixed(1)}% smaller)`);
  console.log(`\n${skipped.length} vendor-only CSS file(s) skipped entirely: ${skipped.map(f => path.basename(f)).join(", ") || "none"}`);
  if (APPLY) {
    console.log(`--apply: originals backed up as *.css.orig, purged content written in place.`);
    console.log(`Rollback: for each *.css.orig, copy it back over the matching .css file.`);
  } else {
    console.log(`Purged files written as *.purged.css alongside originals — did NOT overwrite/deploy them.`);
    console.log(`Review, then manually verify Bootstrap modals/dropdowns/collapses still work before adopting.`);
    console.log(`Re-run with --apply once ready to adopt.`);
  }
}

main().catch((err) => {
  console.error("[purge-css] failed:", err);
  process.exit(1);
});
