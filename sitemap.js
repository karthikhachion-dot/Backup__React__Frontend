// Regenerates public/sitemap.xml against the preferred https://www.hachion.co
// domain, replacing the old hand-written, non-www, stale-dated file.
//
// Fixes made vs. the previous sitemap:
//  - every URL now uses the https://www.hachion.co origin (matches
//    robots.txt's Sitemap: line and the canonical tags set elsewhere in the
//    app — see src/Components/Common/Canonical.jsx)
//  - dropped course URLs that used the old single-segment slug
//    (/courses/:courseName) — that route no longer exists in App.js; the
//    live two-segment URLs (/courses/:categoryName/:courseName) are
//    generated fresh from the courses API below instead
//  - dropped admin-only routes (/admincourse, /addtrending, /courseschedule,
//    /corporatecourses, /reports) and /userdashboard — not public content,
//    now also disallowed in robots.txt
//  - dropped dead entries with no matching route (/loginsuccess,
//    /haveanyquery)
//  - dropped transactional/personalized pages (/login, /register, /enroll/*,
//    /payment/*, /installments/*, /unsubscribe, /lead-form,
//    /enquiryform/*, /review) — thin/duplicate/session-specific content,
//    not meant to rank, so they don't belong in a sitemap
//  - added every individual blog post (previously zero coverage), using the
//    same slug logic as scripts/prerender-blogs.js so the sitemap URL always
//    matches the app's own link + canonical
//  - added every course detail page, using the same slug logic as
//    SitemapPage/Sitemap.jsx's handleCourseDetails
//  - added every workshop detail page, using the same slug logic as
//    Workshop.jsx
//  - per-item <lastmod> where the API gives us a real date (blogs), instead
//    of one static date copied onto all 210 entries
//
// Usage: node sitemap.js   (also runnable via `npm run generate-sitemap`)
// Env:   SITEMAP_API_BASE to point at a different API host (defaults to the
//        live production API, matching what the app itself calls in prod).

const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");

const API_BASE = process.env.SITEMAP_API_BASE || "https://api.test.hachion.co";
const SITE_ORIGIN = process.env.SITE_ORIGIN || "https://www.hachion.co";
const CATEGORY_AUTH = "Bearer 98A4V2IB5X6V7B671Y18QPWMU9Q5TG4S"; // same token SitemapPage/Sitemap.jsx already sends
// Lives at /hachion/sitemap.xml (not the site root) per the required
// robots.txt Sitemap: reference — public/hachion/ is copied into build/
// verbatim by react-scripts, same as any other public/ subfolder.
const OUT_FILE = path.resolve(__dirname, "public", "hachion", "sitemap.xml");

// Picks http vs https based on the URL itself — API_BASE is plain http://
// for a local backend during dev, but https:// in production.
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

const escapeXml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const today = () => new Date().toISOString().slice(0, 10);

// Mirrors SitemapPage/Sitemap.jsx's handleCourseDetails/category slugify.
const courseCategorySlug = (name = "") =>
  name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

const courseNameSlug = (name = "") =>
  name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

// Mirrors scripts/prerender-blogs.js's slugify, so sitemap URLs always match
// what BlogDetails.jsx/Canonical.jsx already generate for the same post.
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

// Mirrors Workshop.jsx's slugify.
const workshopSlug = (title = "") =>
  title
    .toString()
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

// Static, public, indexable routes. Deliberately excludes: auth pages
// (/login, /register, ...), transactional/personalized pages (/enroll/*,
// /payment/*, /installments/*, /unsubscribe, /lead-form, /enquiryform/*,
// /review), and every admin/protected route (see robots.txt).
const STATIC_ROUTES = [
  { path: "/", priority: "1.0", changefreq: "daily" },
  { path: "/courses", priority: "0.9", changefreq: "daily" },
  { path: "/blogs", priority: "0.9", changefreq: "daily" },
  { path: "/workshop", priority: "0.8", changefreq: "weekly" },
  { path: "/corporate", priority: "0.7", changefreq: "monthly" },
  { path: "/aboutus", priority: "0.6", changefreq: "monthly" },
  { path: "/contactus", priority: "0.6", changefreq: "monthly" },
  { path: "/become-instructor", priority: "0.6", changefreq: "monthly" },
  { path: "/instructor-profiles", priority: "0.6", changefreq: "weekly" },
  { path: "/view-all-reviews", priority: "0.5", changefreq: "weekly" },
  { path: "/hire-from-us", priority: "0.5", changefreq: "monthly" },
  { path: "/career", priority: "0.5", changefreq: "weekly" },
  { path: "/summer-tech-bootcamp-for-teens", priority: "0.6", changefreq: "monthly" },
  { path: "/viewfaqs", priority: "0.4", changefreq: "monthly" },
  { path: "/discountdeals", priority: "0.5", changefreq: "weekly" },
  { path: "/sitemap", priority: "0.3", changefreq: "monthly" },
  { path: "/terms", priority: "0.3", changefreq: "yearly" },
  { path: "/privacy", priority: "0.3", changefreq: "yearly" },
  { path: "/refundpolicy", priority: "0.3", changefreq: "yearly" },
];

const urlEntry = ({ loc, lastmod, changefreq, priority }) => `  <url>
    <loc>${escapeXml(loc)}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;

async function main() {
  const entries = [];
  const runDate = today();

  for (const route of STATIC_ROUTES) {
    entries.push(
      urlEntry({
        loc: `${SITE_ORIGIN}${route.path}`,
        lastmod: runDate,
        changefreq: route.changefreq,
        priority: route.priority,
      })
    );
  }

  // Blog posts
  try {
    const blogs = await fetchJson(`${API_BASE}/blog`);
    for (const blog of blogs) {
      const { categorySlug, titleSlug } = blogSlug(blog);
      if (!categorySlug || !titleSlug) continue;
      entries.push(
        urlEntry({
          loc: `${SITE_ORIGIN}/blogs/${categorySlug}/${titleSlug}`,
          lastmod: (blog.date || runDate).slice(0, 10),
          changefreq: "monthly",
          priority: "0.6",
        })
      );
    }
    console.log(`[sitemap] added ${blogs.length} blog posts`);
  } catch (err) {
    console.error(`[sitemap] skipping blog posts — ${err.message}`);
  }

  // Course categories
  try {
    const categories = await fetchJson(`${API_BASE}/course-categories/all`, {
      Authorization: CATEGORY_AUTH,
    });
    for (const category of categories) {
      const slug = courseCategorySlug(category.name || "");
      if (!slug) continue;
      entries.push(
        urlEntry({
          loc: `${SITE_ORIGIN}/courses/${slug}`,
          lastmod: runDate,
          changefreq: "weekly",
          priority: "0.7",
        })
      );
    }
    console.log(`[sitemap] added ${categories.length} course categories`);
  } catch (err) {
    console.error(`[sitemap] skipping course categories — ${err.message}`);
  }

  // Course detail pages
  try {
    const courses = await fetchJson(`${API_BASE}/courses/all`);
    for (const course of courses) {
      if (!course.courseName || !course.courseCategory) continue;
      const categorySlug = courseCategorySlug(course.courseCategory);
      const nameSlug = courseNameSlug(course.courseName);
      if (!categorySlug || !nameSlug) continue;
      entries.push(
        urlEntry({
          loc: `${SITE_ORIGIN}/courses/${categorySlug}/${nameSlug}`,
          lastmod: runDate,
          changefreq: "weekly",
          priority: "0.8",
        })
      );
    }
    console.log(`[sitemap] added ${courses.length} course detail pages`);
  } catch (err) {
    console.error(`[sitemap] skipping course detail pages — ${err.message}`);
  }

  // Workshop detail pages
  try {
    const workshops = await fetchJson(`${API_BASE}/workshopschedule`);
    for (const workshop of workshops) {
      const slug = workshopSlug(workshop.title || "");
      if (!slug) continue;
      entries.push(
        urlEntry({
          loc: `${SITE_ORIGIN}/workshop/${slug}`,
          lastmod: (workshop.date || runDate).slice(0, 10),
          changefreq: "weekly",
          priority: "0.6",
        })
      );
    }
    console.log(`[sitemap] added ${workshops.length} workshop pages`);
  } catch (err) {
    console.error(`[sitemap] skipping workshop pages — ${err.message}`);
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join("\n")}
</urlset>
`;

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, xml, "utf8");
  console.log(`[sitemap] wrote ${entries.length} URLs to ${OUT_FILE}`);
}

main().catch((err) => {
  console.error("[sitemap] failed:", err);
  process.exit(1);
});
