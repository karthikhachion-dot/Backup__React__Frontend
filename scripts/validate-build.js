// Automated build validation — run after `npm run build:full` and before
// deploying. Fails (non-zero exit) on any hard problem; warns on soft ones.
//
// Checks:
//   1. build/robots.txt exists and matches the seo/ source file exactly
//   2. build/hachion/sitemap.xml exists, is well-formed, uses the www domain
//   3. Every <a href="/..."> internal link found in the generated pages
//      resolves to either a real generated build/**/index.html or a known
//      React Router path — catches broken internal links before Google does
//   4. Bundle size regression check (delegates to monitor-bundle-size.js)
//
// Usage: node scripts/validate-build.js

const fs = require("fs");
const path = require("path");
const { execSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const BUILD_DIR = path.join(ROOT, "build");

let failures = 0;
let warnings = 0;
const fail = (msg) => { console.error(`FAIL  ${msg}`); failures += 1; };
const warn = (msg) => { console.warn(`WARN  ${msg}`); warnings += 1; };
const pass = (msg) => console.log(`OK    ${msg}`);

function walkHtml(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, out);
    else if (entry.name === "index.html") out.push(full);
  }
  return out;
}

function checkRobots() {
  const source = path.join(ROOT, "seo", "hachion", "assets", "robots.txt");
  const built = path.join(BUILD_DIR, "robots.txt");
  if (!fs.existsSync(built)) return fail("build/robots.txt missing");
  if (!fs.existsSync(source)) return fail("seo/hachion/assets/robots.txt missing (source of truth)");
  if (fs.readFileSync(source, "utf8") !== fs.readFileSync(built, "utf8")) {
    return fail("build/robots.txt does not match seo/hachion/assets/robots.txt — run npm run build:full, not just react-scripts build");
  }
  pass("robots.txt present and matches source");
}

function checkSitemap() {
  const sitemap = path.join(BUILD_DIR, "hachion", "sitemap.xml");
  if (!fs.existsSync(sitemap)) return fail("build/hachion/sitemap.xml missing");
  const xml = fs.readFileSync(sitemap, "utf8");
  const urlCount = (xml.match(/<loc>/g) || []).length;
  if (urlCount === 0) return fail("sitemap.xml has zero <url> entries");
  const nonWww = (xml.match(/<loc>https:\/\/hachion\.co/g) || []).length;
  if (nonWww > 0) return fail(`sitemap.xml has ${nonWww} non-www URL(s) — should all be https://www.hachion.co`);
  pass(`sitemap.xml present, ${urlCount} URLs, all on the correct domain`);
}

function checkInternalLinks() {
  const files = walkHtml(BUILD_DIR);
  const knownPaths = new Set(files.map((f) => "/" + path.relative(BUILD_DIR, path.dirname(f)).replace(/\\/g, "/").replace(/^\.$/, "")));
  const dynamicPatterns = [/^\/enroll\//, /^\/enroll-now\//, /^\/enroll-self\//, /^\/payment\//, /^\/installments\//, /^\/userdashboard/, /^\/adminlogin/, /^\/login/, /^\/register/, /^\/career\/apply\//, /-instructor-details$/];

  let brokenTotal = 0;
  const brokenSamples = [];
  for (const file of files) {
    const html = fs.readFileSync(file, "utf8");
    const hrefs = [...html.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1].replace(/\/$/, "") || "/");
    for (const href of hrefs) {
      if (knownPaths.has(href)) continue;
      if (dynamicPatterns.some((re) => re.test(href))) continue; // client-only routes, not prerendered by design
      if (/\.(png|jpg|jpeg|webp|svg|ico|pdf|xml|txt|css|js)$/i.test(href)) continue; // static assets, not routes
      brokenTotal += 1;
      if (brokenSamples.length < 10) brokenSamples.push({ file: path.relative(BUILD_DIR, file), href });
    }
  }
  if (brokenTotal > 0) {
    warn(`${brokenTotal} internal link(s) point at a path with no generated page (may be intentional — client-side-only routes)`);
    brokenSamples.forEach((b) => console.log(`      ${b.file} -> ${b.href}`));
  } else {
    pass("all internal links resolve to a generated page or a known client-only route");
  }
}

function checkCompression() {
  const mainJs = fs.readdirSync(path.join(BUILD_DIR, "static", "js")).find((f) => /^main\..*\.js$/.test(f));
  const indexHtml = path.join(BUILD_DIR, "index.html");
  const targets = [
    mainJs && path.join(BUILD_DIR, "static", "js", mainJs),
    indexHtml,
  ].filter(Boolean);

  const missing = targets.filter((f) => !fs.existsSync(`${f}.br`) || !fs.existsSync(`${f}.gz`));
  if (missing.length > 0) {
    return warn(`pre-compressed .br/.gz missing for: ${missing.map((f) => path.relative(BUILD_DIR, f)).join(", ")} — run npm run compress:build`);
  }
  pass("pre-compressed .br/.gz files present for main bundle and index.html");
}

function checkBundleSize() {
  try {
    execSync("node scripts/monitor-bundle-size.js", { cwd: ROOT, stdio: "inherit" });
    pass("bundle size check passed");
  } catch (err) {
    fail("bundle size regression detected (see output above)");
  }
}

function main() {
  if (!fs.existsSync(BUILD_DIR)) {
    console.error("No build/ found — run npm run build:full first.");
    process.exit(1);
  }
  checkRobots();
  checkSitemap();
  checkInternalLinks();
  checkCompression();
  checkBundleSize();

  console.log(`\n${failures} failure(s), ${warnings} warning(s).`);
  process.exit(failures > 0 ? 1 : 0);
}

main();
