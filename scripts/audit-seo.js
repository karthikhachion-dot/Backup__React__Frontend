// Real SEO health audit — scans every generated build/**/index.html (the
// actual pre-rendered output, not theoretical page templates) and checks
// for the required SEO elements. Run after `npm run build:full`.
//
// Usage: node scripts/audit-seo.js

const fs = require("fs");
const path = require("path");

const BUILD_DIR = path.resolve(__dirname, "..", "build");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (entry.name === "index.html") out.push(full);
  }
  return out;
}

function check(html, file) {
  const issues = [];
  const route = "/" + path.relative(BUILD_DIR, path.dirname(file)).replace(/\\/g, "/").replace(/^\.$/, "");

  const title = html.match(/<title>([^<]*)<\/title>/);
  if (!title || !title[1].trim() || title[1].includes("Hachion: Your Learning Partner")) {
    // The generic fallback title is what public/index.html ships before
    // Helmet overrides it — seeing it in a captured page means Helmet
    // never set a real one for this route.
    issues.push("missing/generic <title>");
  }

  if (!/<meta name="description" content="[^"]+"/.test(html)) issues.push("missing meta description");
  if (!/<link rel="canonical" href="[^"]+"/.test(html)) issues.push("missing canonical");
  if (!/<meta property="og:title"/.test(html)) issues.push("missing og:title");
  if (!/<meta property="og:image"/.test(html)) issues.push("missing og:image");
  if (!/<meta name="twitter:card"/.test(html)) issues.push("missing twitter:card");
  if (!/application\/ld\+json/.test(html)) issues.push("missing JSON-LD");
  if (!/<h1[\s>]/.test(html)) issues.push("missing H1");

  const imgTags = html.match(/<img[^>]*>/g) || [];
  const imgsWithoutAlt = imgTags.filter((tag) => !/\salt="/.test(tag));
  if (imgsWithoutAlt.length > 0) issues.push(`${imgsWithoutAlt.length}/${imgTags.length} <img> missing alt`);

  return { route, issues };
}

function main() {
  if (!fs.existsSync(BUILD_DIR)) {
    console.error("No build/ found — run npm run build:full first.");
    process.exit(1);
  }
  const files = walk(BUILD_DIR);
  const results = files.map((f) => check(fs.readFileSync(f, "utf8"), f));
  const withIssues = results.filter((r) => r.issues.length > 0);

  console.log(`Scanned ${results.length} pages.\n`);

  const tally = {};
  withIssues.forEach((r) => r.issues.forEach((i) => {
    const key = i.replace(/^\d+\/\d+ /, ""); // group all "<img> missing alt" variants together
    tally[key] = (tally[key] || 0) + 1;
  }));

  console.log("=== Issue frequency across all pages ===");
  Object.entries(tally).sort((a, b) => b[1] - a[1]).forEach(([issue, count]) => {
    console.log(`  ${count.toString().padStart(4)}  ${issue}`);
  });

  console.log(`\n=== ${withIssues.length}/${results.length} pages have at least one issue ===`);
  withIssues.slice(0, 30).forEach((r) => console.log(`  ${r.route}: ${r.issues.join(", ")}`));
  if (withIssues.length > 30) console.log(`  ... and ${withIssues.length - 30} more`);

  fs.writeFileSync(
    path.join(__dirname, "..", "seo-audit-results.json"),
    JSON.stringify(results, null, 2)
  );
  console.log("\nFull results written to seo-audit-results.json");
}

main();
