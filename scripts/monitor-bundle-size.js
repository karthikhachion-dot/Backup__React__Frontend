// Bundle size monitor — run after every production build to catch
// regressions before they ship. Compares against a saved baseline and
// fails (non-zero exit) if any bundle grows past the configured threshold.
//
// Usage:
//   node scripts/monitor-bundle-size.js              # compare vs baseline
//   node scripts/monitor-bundle-size.js --save        # write current sizes as the new baseline
//
// Recommended: run `node scripts/monitor-bundle-size.js` as part of CI /
// build:full, and re-run with --save whenever a size increase is
// deliberate (e.g. a new feature) so future regressions are measured
// against the new, intentional baseline.

const fs = require("fs");
const path = require("path");

const BUILD_JS_DIR = path.resolve(__dirname, "..", "build", "static", "js");
const BASELINE_FILE = path.resolve(__dirname, "..", "bundle-size-baseline.json");
const REGRESSION_THRESHOLD = 0.10; // fail if any bundle grows more than 10%
const SAVE = process.argv.includes("--save");

function currentSizes() {
  if (!fs.existsSync(BUILD_JS_DIR)) {
    console.error("No build/static/js — run npm run build first.");
    process.exit(1);
  }
  const sizes = {};
  for (const file of fs.readdirSync(BUILD_JS_DIR)) {
    if (!file.endsWith(".js")) continue;
    // Strip the content hash so the same logical chunk is comparable
    // across builds even though its hash (and therefore filename) changes
    // every time its content changes.
    const key = file.replace(/\.[a-f0-9]{8,}(\.chunk)?\.js$/, "$1.js").replace(/^main\.[a-f0-9]+\.js$/, "main.js");
    sizes[key] = fs.statSync(path.join(BUILD_JS_DIR, file)).size;
  }
  return sizes;
}

function main() {
  const current = currentSizes();
  const totalCurrent = Object.values(current).reduce((a, b) => a + b, 0);

  if (SAVE || !fs.existsSync(BASELINE_FILE)) {
    fs.writeFileSync(BASELINE_FILE, JSON.stringify(current, null, 2));
    console.log(`Baseline saved: ${Object.keys(current).length} bundles, ${(totalCurrent / 1024 / 1024).toFixed(2)} MB total.`);
    return;
  }

  const baseline = JSON.parse(fs.readFileSync(BASELINE_FILE, "utf8"));
  const totalBaseline = Object.values(baseline).reduce((a, b) => a + b, 0);

  let regressions = 0;
  const rows = [];
  const allKeys = new Set([...Object.keys(baseline), ...Object.keys(current)]);
  for (const key of allKeys) {
    const before = baseline[key] || 0;
    const after = current[key] || 0;
    const delta = before === 0 ? Infinity : (after - before) / before;
    const flag = before > 0 && delta > REGRESSION_THRESHOLD ? "  ⚠ REGRESSION" : "";
    if (flag) regressions += 1;
    if (before !== after) {
      rows.push({
        key,
        before: (before / 1024).toFixed(1),
        after: (after / 1024).toFixed(1),
        delta: before === 0 ? "new" : `${delta >= 0 ? "+" : ""}${(delta * 100).toFixed(1)}%`,
        flag,
      });
    }
  }

  console.log(`Total: ${(totalBaseline / 1024 / 1024).toFixed(2)} MB -> ${(totalCurrent / 1024 / 1024).toFixed(2)} MB\n`);
  if (rows.length === 0) {
    console.log("No bundle size changes since baseline.");
  } else {
    rows.forEach((r) => console.log(`${r.before.padStart(8)} KB -> ${r.after.padStart(8)} KB  (${r.delta})  ${r.key}${r.flag}`));
  }

  if (regressions > 0) {
    console.error(`\n${regressions} bundle(s) grew more than ${REGRESSION_THRESHOLD * 100}% — investigate before deploying.`);
    process.exit(1);
  }
  console.log("\nNo regressions past threshold.");
}

main();
