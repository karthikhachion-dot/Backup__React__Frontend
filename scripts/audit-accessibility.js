// Real accessibility audit — scans every generated build/**/index.html for
// common, mechanically-detectable a11y issues. This is NOT a replacement
// for axe-core/Lighthouse (those catch far more, including runtime/ARIA
// state issues) but it runs with zero extra dependencies against the
// actual rendered output and catches the highest-impact structural issues.
//
// Usage: node scripts/audit-accessibility.js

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

  // Images without alt text (already tracked by audit-seo.js too, but alt
  // text is as much an accessibility issue as an SEO one)
  const imgs = html.match(/<img[^>]*>/g) || [];
  const imgsNoAlt = imgs.filter((t) => !/\salt="/.test(t));
  if (imgsNoAlt.length) issues.push(`${imgsNoAlt.length} <img> missing alt`);

  // Heading hierarchy: more than one H1, or a heading level skip (h1 -> h3
  // with no h2) both hurt screen-reader navigation.
  const headingMatches = [...html.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));
  const h1Count = headingMatches.filter((h) => h === 1).length;
  if (h1Count > 1) issues.push(`${h1Count} <h1> tags (should be exactly 1)`);
  for (let i = 1; i < headingMatches.length; i++) {
    if (headingMatches[i] - headingMatches[i - 1] > 1) {
      issues.push(`heading level skip: h${headingMatches[i - 1]} -> h${headingMatches[i]}`);
      break; // one mention per page is enough detail for a summary pass
    }
  }

  // Buttons/links with no accessible name at all (no text content, no
  // aria-label, no title) are invisible to screen readers.
  const iconOnlyButtons = (html.match(/<button(?![^>]*aria-label)[^>]*>\s*<(?:svg|img)[^>]*>\s*<\/button>/g) || []).length;
  if (iconOnlyButtons) issues.push(`${iconOnlyButtons} icon-only <button> with no aria-label`);

  // Form inputs without an associated label/aria-label/placeholder.
  const inputs = html.match(/<input(?![^>]*type="hidden")[^>]*>/g) || [];
  const inputsNoLabel = inputs.filter(
    (t) => !/\saria-label="/.test(t) && !/\splaceholder="/.test(t) && !/\sid="/.test(t)
  );
  if (inputsNoLabel.length) issues.push(`${inputsNoLabel.length} <input> with no label/aria-label/placeholder/id`);

  // Links that only make sense out of context ("click here", "read more"
  // with nothing else) are a common screen-reader complaint.
  const vagueLinks = (html.match(/<a[^>]*>\s*(click here|read more|learn more)\s*<\/a>/gi) || []).length;
  if (vagueLinks) issues.push(`${vagueLinks} link(s) with non-descriptive text only`);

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
    const key = i.replace(/^\d+ /, "");
    tally[key] = (tally[key] || 0) + 1;
  }));

  console.log("=== Issue frequency across all pages ===");
  Object.entries(tally).sort((a, b) => b[1] - a[1]).forEach(([issue, count]) => {
    console.log(`  ${count.toString().padStart(4)}  ${issue}`);
  });

  console.log(`\n=== ${withIssues.length}/${results.length} pages have at least one issue ===`);
  withIssues.slice(0, 20).forEach((r) => console.log(`  ${r.route}: ${r.issues.join(", ")}`));
  if (withIssues.length > 20) console.log(`  ... and ${withIssues.length - 20} more`);

  fs.writeFileSync(
    path.join(__dirname, "..", "accessibility-audit-results.json"),
    JSON.stringify(results, null, 2)
  );
  console.log("\nFull results written to accessibility-audit-results.json");
}

main();
