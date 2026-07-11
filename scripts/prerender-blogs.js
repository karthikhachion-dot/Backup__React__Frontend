// Generates one real static index.html per blog post inside the build
// output, with that blog's own og:*/twitter:* tags baked in.
//
// Why: social crawlers don't execute JS, so react-helmet-async's per-blog
// tags never reach them (see SEO-FIXES.md section 2.3/2.4). This script is
// a code-only alternative to running the prerender/ Node service + nginx
// bot-doorway: it writes a real file at build/blogs/<category>/<slug>/index.html
// for every blog, so nginx's existing SPA fallback
// (`try_files $uri $uri/ /index.html;`) serves THAT file directly for that
// exact URL — no bot detection, no extra process. Real visitors still get
// the full app: the file is a copy of the normal build shell (same JS
// bundle reference), so React boots and hydrates over it as usual.
//
// Must be re-run whenever a blog is added/edited, before shipping the
// build (fits a weekly ~2-posts/week cadence — rerun it as part of the
// normal deploy: `npm run build && node scripts/prerender-blogs.js`).
//
// Usage: node scripts/prerender-blogs.js [buildDir]   (buildDir default: build)

const fs = require("fs");
const path = require("path");
const https = require("https");
const sharp = require("sharp");

const API_BASE = process.env.BLOG_API_BASE || "https://api.test.hachion.co";
const SITE_ORIGIN = process.env.SITE_ORIGIN || "https://www.hachion.co";
const buildDir = path.resolve(process.argv[2] || "build");
const SOCIAL_IMAGE_DIR = "social-images";

const fetchJson = (url) =>
  new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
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
            reject(err);
          }
        });
      })
      .on("error", reject);
  });

const fetchBuffer = (url) =>
  new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`${url} -> HTTP ${res.statusCode}`));
          return;
        }
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve(Buffer.concat(chunks)));
      })
      .on("error", reject);
  });

// WhatsApp's link-preview crawler has well-documented reliability problems
// with WebP images (blank previews even with otherwise-correct tags), so
// og:image/twitter:image always get a JPG regardless of the source format
// — the on-page image (via the API URL) stays WebP/whatever it already is.
const socialImageCache = new Map();
async function getSocialImageUrl(blogImagePath) {
  if (!blogImagePath) {
    return `${SITE_ORIGIN}/industry-recognized-it-certifications-social.jpg`;
  }
  if (socialImageCache.has(blogImagePath)) {
    return socialImageCache.get(blogImagePath);
  }

  const outName = `${path
    .basename(blogImagePath, path.extname(blogImagePath))
    .replace(/[^\w-]/g, "_")}.jpg`;
  const outDir = path.join(buildDir, SOCIAL_IMAGE_DIR);
  const outPath = path.join(outDir, outName);
  const url = `${SITE_ORIGIN}/${SOCIAL_IMAGE_DIR}/${outName}`;

  try {
    const sourceUrl = `${API_BASE}/ uploads/prod/blogs/${blogImagePath}`;
    const buffer = await fetchBuffer(sourceUrl);
    fs.mkdirSync(outDir, { recursive: true });
    await sharp(buffer).jpeg({ quality: 85 }).toFile(outPath);
    socialImageCache.set(blogImagePath, url);
    return url;
  } catch (err) {
    console.error(
      `[prerender-blogs] JPG conversion failed for ${blogImagePath}:`,
      err.message
    );
    const fallback = `${SITE_ORIGIN}/industry-recognized-it-certifications-social.jpg`;
    socialImageCache.set(blogImagePath, fallback);
    return fallback;
  }
}

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Replaces the content="" of an existing <meta property|name="key" ...>
// tag. Returns html unchanged if that tag isn't present in the shell.
const setMetaContent = (html, attr, key, value) => {
  const re = new RegExp(`(<meta ${attr}="${key}" content=")[^"]*(")`);
  return re.test(html) ? html.replace(re, `$1${escapeHtml(value)}$2`) : html;
};

// Mirrors the slug logic in BlogList.jsx / MoreBlogs.jsx handleCardClick,
// so generated files land at the exact URL the app already links to.
const slugify = (blog) => {
  const categorySlug = (blog.category_name || "")
    .replace(/\s+/g, "-")
    .toLowerCase();
  const hasShortTitle = blog.shortTitle && blog.shortTitle.trim() !== "";
  const titleSlug = hasShortTitle
    ? blog.shortTitle.toLowerCase().replace(/\s+/g, "-")
    : `${(blog.title || "")
        .toLowerCase()
        .replace(/[^\w\s-]/g, "")
        .replace(/\s+/g, "-")}-${blog.id}`;
  return { categorySlug, titleSlug };
};

async function main() {
  const shellPath = path.join(buildDir, "index.html");
  if (!fs.existsSync(shellPath)) {
    console.error(
      `[prerender-blogs] no build output at ${shellPath} — run "npm run build" first.`
    );
    process.exit(1);
  }
  const shell = fs.readFileSync(shellPath, "utf8");
  const blogs = await fetchJson(`${API_BASE}/blog`);

  let written = 0;
  for (const blog of blogs) {
    const { categorySlug, titleSlug } = slugify(blog);
    if (!categorySlug || !titleSlug) continue;

    const pageUrl = `${SITE_ORIGIN}/blogs/${categorySlug}/${titleSlug}`;
    const title = blog.meta_title || blog.title || "Hachion Blogs";
    const description =
      blog.meta_description ||
      "Transform your career with Hachion's Online IT Courses.";
    const image = await getSocialImageUrl(blog.blog_image);

    let html = shell.replace(/<title>.*?<\/title>/, `<title>${escapeHtml(title)}</title>`);
    html = setMetaContent(html, "property", "og:type", "article");
    html = setMetaContent(html, "property", "og:title", title);
    html = setMetaContent(html, "property", "og:description", description);
    html = setMetaContent(html, "property", "og:image", image);
    html = setMetaContent(html, "name", "twitter:title", title);
    html = setMetaContent(html, "name", "twitter:description", description);
    html = setMetaContent(html, "name", "twitter:image", image);
    html = html.replace(
      "</head>",
      `<meta property="og:url" content="${escapeHtml(pageUrl)}" />\n` +
        `<meta property="article:publisher" content="https://www.facebook.com/hachion.official/" />\n` +
        `<link rel="canonical" href="${escapeHtml(pageUrl)}" />\n</head>`
    );

    const outDir = path.join(buildDir, "blogs", categorySlug, titleSlug);
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, "index.html"), html);
    written += 1;
  }

  console.log(
    `[prerender-blogs] wrote ${written} static blog pages into ${path.join(buildDir, "blogs")}`
  );
}

main().catch((err) => {
  console.error("[prerender-blogs] failed:", err);
  process.exit(1);
});
