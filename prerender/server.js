// Bot-doorway prerender service for blog pages.
//
// hachion.co is a client-side-rendered React app: og:*/twitter:* meta tags
// are injected into <head> by react-helmet-async only after the JS bundle
// runs. Social crawlers (Twitterbot, facebookexternalhit, LinkedInBot,
// WhatsApp, ...) fetch pages over plain HTTP and do not execute JavaScript,
// so they only ever see the static shell in public/index.html — never the
// blog-specific title/image. This service is not meant to be reached by
// real users: nginx should proxy_pass to it only for requests whose
// User-Agent matches a known crawler, on /blogs/:category/:title (see
// nginx-bot-doorway.conf). Everyone else keeps hitting the normal SPA build.

const http = require("http");
const https = require("https");
const path = require("path");
const { URL } = require("url");
const sharp = require("sharp");

const PORT = process.env.PRERENDER_PORT || 4321;
const API_BASE = process.env.BLOG_API_BASE || "https://api.test.hachion.co";
const SITE_ORIGIN = process.env.SITE_ORIGIN || "https://www.hachion.co";
const DEFAULT_IMAGE = `${SITE_ORIGIN}/industry-recognized-it-certifications-social.jpg`;

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const fetchJson = (url) =>
  new Promise((resolve, reject) => {
    https
      .get(url, (res) => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`Blog API responded with ${res.statusCode}`));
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

// WhatsApp's link-preview crawler is unreliable with WebP images (blank
// previews even with correct tags), so og:image/twitter:image are always
// served as JPG regardless of the source format. Converted once per image
// and cached in memory — served back from this same process at
// /social-images/<name>.jpg (nginx must proxy that path unconditionally,
// not just for bot user-agents, since it's the actual image byte fetch).
const socialImageCache = new Map();
async function getSocialImageUrl(blogImagePath) {
  if (!blogImagePath) return DEFAULT_IMAGE;
  if (socialImageCache.has(blogImagePath)) {
    return `${SITE_ORIGIN}/social-images/${socialImageCache.get(blogImagePath).name}`;
  }
  const name = `${path
    .basename(blogImagePath, path.extname(blogImagePath))
    .replace(/[^\w-]/g, "_")}.jpg`;
  try {
    const buffer = await fetchBuffer(`${API_BASE}/ uploads/prod/blogs/${blogImagePath}`);
    const jpgBuffer = await sharp(buffer).jpeg({ quality: 85 }).toBuffer();
    socialImageCache.set(blogImagePath, { name, buffer: jpgBuffer });
    return `${SITE_ORIGIN}/social-images/${name}`;
  } catch (err) {
    console.error(`[prerender] JPG conversion failed for ${blogImagePath}:`, err.message);
    return DEFAULT_IMAGE;
  }
}

const renderHtml = ({ title, description, image, url }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<meta name="description" content="${escapeHtml(description)}" />
<link rel="canonical" href="${escapeHtml(url)}" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="Hachion" />
<meta property="og:title" content="${escapeHtml(title)}" />
<meta property="og:description" content="${escapeHtml(description)}" />
<meta property="og:image" content="${escapeHtml(image)}" />
<meta property="og:url" content="${escapeHtml(url)}" />
<meta property="article:publisher" content="https://www.facebook.com/hachion.official/" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:site" content="@hachionofficial" />
<meta name="twitter:title" content="${escapeHtml(title)}" />
<meta name="twitter:description" content="${escapeHtml(description)}" />
<meta name="twitter:image" content="${escapeHtml(image)}" />
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<p>${escapeHtml(description)}</p>
<a href="${escapeHtml(url)}">${escapeHtml(url)}</a>
</body>
</html>
`;

const blogRouteRe = /^\/blogs\/([^/]+)\/([^/]+)\/?$/;

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, SITE_ORIGIN);

  if (requestUrl.pathname === "/healthz") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }

  const imageMatch = requestUrl.pathname.match(/^\/social-images\/([\w-]+\.jpg)$/);
  if (imageMatch) {
    const cached = [...socialImageCache.values()].find((v) => v.name === imageMatch[1]);
    if (!cached) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not found");
      return;
    }
    res.writeHead(200, {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    });
    res.end(cached.buffer);
    return;
  }

  const match = requestUrl.pathname.match(blogRouteRe);
  if (!match) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
    return;
  }

  const [, categorySlug, titleSlug] = match;
  const pageUrl = `${SITE_ORIGIN}${requestUrl.pathname}`;
  const shortTitle = decodeURIComponent(titleSlug).replace(/-/g, " ");

  let payload = {
    title: "Hachion Blogs",
    description: "Transform your career with Hachion's Online IT Courses.",
    image: DEFAULT_IMAGE,
    url: pageUrl,
  };

  try {
    const blog = await fetchJson(
      `${API_BASE}/blog/check/${encodeURIComponent(shortTitle)}`
    );
    if (blog && blog.title) {
      payload = {
        title: blog.meta_title || blog.title,
        description:
          blog.meta_description || payload.description,
        image: await getSocialImageUrl(blog.blog_image),
        url: pageUrl,
      };
    }
  } catch (err) {
    console.error(`[prerender] blog lookup failed for "${shortTitle}":`, err.message);
    // fall through and serve the generic Hachion card instead of erroring
  }

  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(renderHtml(payload));
});

server.listen(PORT, () => {
  console.log(`[prerender] bot-doorway service listening on :${PORT}`);
});
