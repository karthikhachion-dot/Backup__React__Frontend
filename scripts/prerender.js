// Generates real, fully-rendered static HTML for every public, SEO-critical
// route by running the actual production build in headless Chromium
// (Puppeteer) and capturing the live DOM after the app has finished
// rendering — not by string-replacing meta tags onto an otherwise-empty
// `<div id="root"></div>` shell.
//
// Why this instead of a Node-side ReactDOMServer render: recreating this
// app's exact runtime outside a browser would mean reproducing React
// Query's cache/fetch behavior, react-router's matching, react-helmet-async,
// and half a dozen components' own direct axios calls, all headless.
// Running the real, already-working build in a real browser sidesteps all
// of that — whatever a visitor's browser shows is exactly what gets
// captured, including whatever <title>/meta/JSON-LD react-helmet-async set
// once data finished loading. This supersedes scripts/prerender-blogs.js's
// narrower meta-tag-only approach for the routes it covers below (that
// script also does WebP->JPG social-image conversion for WhatsApp, which is
// NOT reproduced here yet — see the report for that follow-up).
//
// Usage:
//   npm run build                        # produces build/ once, as normal
//   node scripts/prerender.js             # crawl every route, full run
//   node scripts/prerender.js --limit=10  # smoke-test: only the first 10
//
// Env:
//   PRERENDER_API_BASE - API host for blog/course/workshop data
//                        (defaults to the live production API, matching
//                        sitemap.js's default)

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const puppeteer = require("puppeteer");

const BUILD_DIR = path.resolve(__dirname, "..", "build");
const API_BASE = process.env.PRERENDER_API_BASE || "https://api.test.hachion.co";
const SITE_ORIGIN = process.env.SITE_ORIGIN || "https://www.hachion.co";
const CATEGORY_AUTH = "Bearer 98A4V2IB5X6V7B671Y18QPWMU9Q5TG4S";
// Serves the local build on the exact origin (http://localhost:3000) that
// both the local dev backend AND the production API's CORS config already
// whitelist (verified via curl against both). Matching the real origin
// means the browser's CORS check passes naturally — no header spoofing or
// request proxying needed. Don't run this at the same time as `npm start`
// (which also wants port 3000); they're not meant to run concurrently.
const PORT = 3000;

const LIMIT = (() => {
  const arg = process.argv.find((a) => a.startsWith("--limit="));
  return arg ? Number(arg.split("=")[1]) : null;
})();

// ---------------------------------------------------------------------
// Route list — public/SEO-critical only. Mirrors sitemap.js's exclusions:
// auth, dashboard, admin, payment/enrollment funnels are never prerendered,
// matching the "Private Pages" list this was scoped against.
// ---------------------------------------------------------------------
const STATIC_ROUTES = [
  "/",
  "/courses",
  "/blogs",
  "/workshop",
  "/corporate",
  "/aboutus",
  "/contactus",
  "/become-instructor",
  "/instructor-profiles",
  "/view-all-reviews",
  "/hire-from-us",
  "/career",
  "/summer-tech-bootcamp-for-teens",
  "/viewfaqs",
  "/discountdeals",
  "/sitemap",
  "/terms",
  "/privacy",
  "/refundpolicy",
];

// Picks http vs https based on the URL itself — API_BASE is plain http://
// for a local backend during dev, but https:// in production, and this
// helper needs to work with both rather than assuming one.
const fetchJson = (url, headers = {}) =>
  new Promise((resolve, reject) => {
    const client = url.startsWith("https:") ? https : http;
    client
      .get(url, { headers }, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`${url} -> HTTP ${res.statusCode}`));
          return;
        }
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (err) {
            reject(new Error(`${url} -> invalid JSON (${err.message})`));
          }
        });
      })
      .on("error", reject);
  });

const courseSlug = (name = "") =>
  name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

const blogSlug = (blog) => {
  const categorySlug = (blog.category_name || "").replace(/\s+/g, "-").toLowerCase();
  const hasShortTitle = blog.shortTitle && blog.shortTitle.trim() !== "";
  const titleSlug = hasShortTitle
    ? blog.shortTitle.toLowerCase().replace(/\s+/g, "-")
    : `${(blog.title || "")
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-")}-${blog.id}`;
  return { categorySlug, titleSlug };
};

const workshopSlug = (title = "") =>
  title
    .toString()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

async function collectRoutes() {
  const routes = [...STATIC_ROUTES];

  try {
    const blogs = await fetchJson(`${API_BASE}/blog`);
    for (const blog of blogs) {
      const { categorySlug, titleSlug } = blogSlug(blog);
      if (categorySlug && titleSlug) routes.push(`/blogs/${categorySlug}/${titleSlug}`);
    }
    console.log(`[prerender] +${blogs.length} blog routes`);
  } catch (err) {
    console.error(`[prerender] skipping blog routes — ${err.message}`);
  }

  try {
    const categories = await fetchJson(`${API_BASE}/course-categories/all`, {
      Authorization: CATEGORY_AUTH,
    });
    for (const category of categories) {
      const slug = courseSlug(category.name || "");
      if (slug) routes.push(`/courses/${slug}`);
    }
    console.log(`[prerender] +${categories.length} course category routes`);
  } catch (err) {
    console.error(`[prerender] skipping course category routes — ${err.message}`);
  }

  try {
    const courses = await fetchJson(`${API_BASE}/courses/all`);
    for (const course of courses) {
      if (!course.courseName || !course.courseCategory) continue;
      const cat = courseSlug(course.courseCategory);
      const name = courseSlug(course.courseName);
      if (cat && name) routes.push(`/courses/${cat}/${name}`);
    }
    console.log(`[prerender] +${courses.length} course detail routes`);
  } catch (err) {
    console.error(`[prerender] skipping course detail routes — ${err.message}`);
  }

  try {
    const workshops = await fetchJson(`${API_BASE}/workshopschedule`);
    for (const workshop of workshops) {
      const slug = workshopSlug(workshop.title || "");
      if (slug) routes.push(`/workshop/${slug}`);
    }
    console.log(`[prerender] +${workshops.length} workshop routes`);
  } catch (err) {
    console.error(`[prerender] skipping workshop routes — ${err.message}`);
  }

  return LIMIT ? routes.slice(0, LIMIT) : routes;
}

// ---------------------------------------------------------------------
// Minimal static file server with SPA fallback (mirrors nginx's
// `try_files $uri $uri/ /index.html;`), serving the real build/ output so
// Puppeteer loads the exact same bundle a production visitor would get.
// ---------------------------------------------------------------------
const MIME_TYPES = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".xml": "application/xml",
  ".map": "application/json",
};

function serveFile(filePath, res) {
  const ext = path.extname(filePath);
  res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
  fs.createReadStream(filePath).pipe(res);
}

function startServer(rootIndexHtml) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split("?")[0]);
      const filePath = path.join(BUILD_DIR, urlPath);

      fs.stat(filePath, (err, stats) => {
        if (!err && stats.isFile()) return serveFile(filePath, res);

        const withIndex = path.join(filePath, "index.html");
        fs.stat(withIndex, (err2, stats2) => {
          if (!err2 && stats2.isFile()) return serveFile(withIndex, res);
          // SPA fallback — always the pristine root shell, held in memory
          // so routes crawled earlier never leak into routes crawled later.
          res.setHeader("Content-Type", "text/html");
          res.end(rootIndexHtml);
        });
      });
    });
    server.listen(PORT, () => resolve(server));
  });
}

function outputPathFor(route) {
  if (route === "/") return path.join(BUILD_DIR, "index.html");
  return path.join(BUILD_DIR, route, "index.html");
}

async function main() {
  const shellPath = path.join(BUILD_DIR, "index.html");
  if (!fs.existsSync(shellPath)) {
    console.error(`[prerender] no build output at ${shellPath} — run "npm run build" first.`);
    process.exit(1);
  }
  // Read the pristine shell BEFORE any route gets written, and keep serving
  // this exact string as the SPA fallback for the whole run — otherwise the
  // first route we render to build/index.html would start "leaking" into
  // every other route's fallback for the rest of the crawl.
  const pristineShell = fs.readFileSync(shellPath, "utf8");

  const routes = await collectRoutes();
  console.log(`[prerender] ${routes.length} total routes to render`);

  const server = await startServer(pristineShell);
  const browser = await puppeteer.launch({ headless: "new" });

  let ok = 0;
  let failed = 0;
  const homepageResult = { html: null };

  for (const route of routes) {
    const page = await browser.newPage();
    try {
      await page.setViewport({ width: 1280, height: 900 });

      try {
        // networkidle2 (not networkidle0): public/index.html fires a
        // delayed analytics/IP-lookup beacon ~4-5s after load on every
        // page (getUserDetails -> api/check-ip, ipinfo.io, a Google Chat
        // webhook). That's irrelevant to page content but can keep a
        // connection open past a strict zero-in-flight-requests bar,
        // causing an otherwise-fine page to time out. networkidle2
        // tolerates a couple of lingering background connections.
        await page.goto(`http://localhost:${PORT}${route}`, {
          waitUntil: "networkidle2",
          timeout: 30000,
        });
      } catch (navErr) {
        // Even on timeout, capture whatever the page actually rendered —
        // the real content is very likely already there; only a
        // background beacon is still pending. Surface it as a warning
        // rather than silently treating a good page as a hard failure.
        console.warn(`[prerender] ${route}: ${navErr.message} — capturing current DOM anyway`);
      }
      // Small safety buffer: leaves one React render tick to flush state
      // set in a fetch's .then() callback right at the idle threshold.
      await new Promise((r) => setTimeout(r, 600));

      const html = await page.content();

      if (route === "/") {
        // Deferred: written last so the SPA fallback above keeps serving
        // the pristine shell for every other route during the crawl.
        homepageResult.html = html;
      } else {
        const outPath = outputPathFor(route);
        fs.mkdirSync(path.dirname(outPath), { recursive: true });
        fs.writeFileSync(outPath, html, "utf8");
      }
      ok += 1;
      if (ok % 25 === 0) console.log(`[prerender] ${ok}/${routes.length} done...`);
    } catch (err) {
      failed += 1;
      console.error(`[prerender] FAILED ${route}: ${err.message}`);
    } finally {
      await page.close();
    }
  }

  if (homepageResult.html) {
    fs.writeFileSync(shellPath, homepageResult.html, "utf8");
  }

  await browser.close();
  server.close();

  console.log(`[prerender] done. ${ok} rendered, ${failed} failed, out of ${routes.length}.`);
  if (failed > 0) process.exitCode = 1;
}

main().catch((err) => {
  console.error("[prerender] fatal:", err);
  process.exit(1);
});
