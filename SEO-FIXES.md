# SEO Fixes — Course Pages & Blog Pages

Date: 2026-06-26

This document records, step by step, the SEO issues that were reported and exactly what was changed to fix them.

---

## 1. Course Pages

### 1.1 Open Graph URL missing `www`

**Issue:** `og:url` was rendered without `www`, e.g.:
```html
<meta property="og:url" content="https://hachion.co/courses/business-analyst/business-analyst-banking-domain">
```

**Investigation:**
- The course detail route `/courses/:categoryName/:courseName` is rendered by [NewCourseDetails.jsx](src/Components/UserPanel/NewcoursePage/NewCourseDetails.jsx), which renders its own `<Helmet>` AND mounts the `<CourseBanner>` child component (which also renders a `<Helmet>`).
- `CourseBanner.jsx` already built its `og:url` correctly with `www` (via `canonicalUrl`), **but** `CourseBanner` only renders its `<Helmet>` once its course data has loaded — while loading or on error it returns early without any `<Helmet>` at all.
- That means the parent's `<Helmet>` in `NewCourseDetails.jsx` is what crawlers/SEO tools actually see, and it was building the URL manually without `www`.

**Fix:** [NewCourseDetails.jsx:163-165](src/Components/UserPanel/NewcoursePage/NewCourseDetails.jsx#L163-L165)
```diff
- content={`https://hachion.co/courses/${categoryName}/${courseName}`}
+ content={`https://www.hachion.co/courses/${categoryName}/${courseName}`}
```

### 1.2 Open Graph Image empty

**Issue:**
```html
<meta property="og:image" content="">
```

**Investigation:** Same `NewCourseDetails.jsx` `<Helmet>` block as above. The `og:image` content was set directly to `courseData.metaImage` with no fallback — if a course's `metaImage` field is empty/missing in the database, the tag renders empty.

**Fix:** [NewCourseDetails.jsx:159-161](src/Components/UserPanel/NewcoursePage/NewCourseDetails.jsx#L159-L161)
```diff
- content={courseData.metaImage}
+ content={courseData.metaImage || "https://www.hachion.co/industry-recognized-it-certifications.webp"}
```

### 1.3 EducationalOrganization schema — wrong email

**Issue:** Structured data on course pages listed:
```
"email": "info@hachion.co"
```

**Investigation:** Found in the `EducationalOrganization` JSON-LD block inside [CourseBanner.jsx](src/Components/UserPanel/NewcoursePage/components/CourseBanner.jsx), which is shared by every course page (one dynamic template for all courses).

**Fix:** [CourseBanner.jsx:582](src/Components/UserPanel/NewcoursePage/components/CourseBanner.jsx#L582)
```diff
- "email": "info@hachion.co",
+ "email": "trainings@hachion.co",
```

### 1.4 FAQ schema — leading space in questions

**Issue:** Some FAQ questions in the `FAQPage` schema had a leading space, e.g.:
```
" What learning formats are available for CEH training?"
```

**Investigation:** The FAQ schema is built in [CourseBanner.jsx](src/Components/UserPanel/NewcoursePage/components/CourseBanner.jsx) from `faq.faq_title`, which comes straight from the API/database with no trimming. Since `CourseBanner.jsx` is the single shared template for all course pages, fixing it here fixes every course page that has this issue.

**Fix:** [CourseBanner.jsx:537](src/Components/UserPanel/NewcoursePage/components/CourseBanner.jsx#L537)
```diff
- "name": faq.faq_title || "",
+ "name": (faq.faq_title || "").trim(),
```

### Note — not changed
[OldcoursePage/CourseDetails.jsx](src/Components/UserPanel/OldcoursePage/CourseDetails.jsx) has the same missing-`www` bug in its `og:url`/`og:image`, but this component is **not used** — its import is commented out in `App.js`, and the live route renders `NewCourseDetails.jsx` instead. Left untouched; flagged in case it should be cleaned up or deleted later.

---

## 2. Blog Pages

### 2.1 Published/Modified date mismatch

**Issue:** The date shown on the blog page did not always match the `datePublished` / `dateModified` values in the structured data.

**Investigation:**
- Blog dates are stored as a plain date string, `YYYY-MM-DD` (e.g. `2026-06-20`), in the `date` field (set via `new Date().toISOString().split('T')[0]` in the admin panel).
- In [BlogDetails.jsx](src/Components/UserPanel/BlogDetails.jsx), the `BlogPosting` JSON-LD schema uses this raw string directly for both `datePublished` and `dateModified` — correct and unaffected by timezone.
- However, the **visible** date on the page was computed with:
  ```js
  const d = new Date(selectedBlog.date);     // parsed as UTC midnight
  d.toLocaleDateString("en-US", { day, month, year });  // formatted in the BROWSER'S LOCAL timezone
  ```
  A date-only string like `"2026-06-20"` is parsed by JavaScript as **UTC midnight**. When then formatted with `toLocaleDateString` in a timezone behind UTC (e.g. US timezones), the displayed date rolls back to the previous day. Meanwhile the structured data still correctly says `2026-06-20`. This produces a real, visible mismatch between the page content and the schema for visitors/crawlers in those timezones.

**Fix:** Force the display formatting to use UTC, the same reference frame as the stored value, in both places the date is shown:

1. Main blog detail date — [BlogDetails.jsx:487-496](src/Components/UserPanel/BlogDetails.jsx#L487-L496)
   ```diff
     return d.toLocaleDateString("en-US", {
       day: "2-digit",
       month: "long",
       year: "numeric",
   +   timeZone: "UTC",
     });
   ```

2. Recent posts list date — [BlogDetails.jsx:728-737](src/Components/UserPanel/BlogDetails.jsx#L728-L737)
   ```diff
     return d.toLocaleDateString("en-US", {
       day: "2-digit",
       month: "long",
       year: "numeric",
   +   timeZone: "UTC",
     });
   ```

No change was needed in the JSON-LD itself (`datePublished`/`dateModified` already use the raw, correct date string) — the bug was purely in how the same value was being re-interpreted for on-screen display.

---

### 2.2 Social share buttons redirected to Hachion's own profile pages instead of sharing the blog

**Issue:** Clicking the Facebook/Twitter/LinkedIn/WhatsApp icons on a blog page opened `facebook.com/hachion.official`, `x.com/hachionofficial`, etc. — Hachion's own pages — instead of a share dialog for the blog post itself.

**Fix:** [BlogDetails.jsx:228-263](src/Components/UserPanel/BlogDetails.jsx#L228-L263) and [BlogDetailComponents/MobileShareButton.jsx:31-59](src/Components/UserPanel/BlogDetailComponents/MobileShareButton.jsx#L31-L59) — replaced the hardcoded profile-page links with each platform's real share-intent URL (`facebook.com/sharer/sharer.php`, `twitter.com/intent/tweet`, `linkedin.com/sharing/share-offsite`, `wa.me`), pre-filled with the blog's URL/title. The Twitter intent also adds `&via=hachionofficial` and a `twitter:site` meta tag so the official handle is tagged/attributed on the shared post.

Also fixed in the same pass: the shared URL was built from `window.location.href`, which leaks `localhost:3000` (or whatever host is running the app) into the shared link. Both files now build it from a fixed `https://www.hachion.co` origin + `window.location.pathname` instead, matching the `canonicalUrl` pattern already used in `CourseBanner.jsx`.

### 2.3 Shared blog links show no image/title card on social media (root cause, separate from 2.2)

**Issue:** Even with correct share URLs (2.2) and correct `og:image`/`twitter:image` tags in `BlogDetails.jsx`'s `<Helmet>`, no image or title ever appears when a blog link is pasted into X/Facebook/LinkedIn/WhatsApp.

**Investigation:** Confirmed by fetching the production blog URL with a `Twitterbot` user-agent (`curl -A "Twitterbot/1.0" https://www.hachion.co/blogs/...`) — the raw HTML nginx serves contains **no** `og:`/`twitter:` tags at all, just a generic `<title>Hachion: Your Learning Partner</title>` and an empty `<div id="root"></div>`. This app is client-side-rendered: `react-helmet-async` injects the blog-specific meta tags into `<head>` only after the JS bundle runs in a browser. Social crawlers fetch pages over plain HTTP and don't execute JavaScript, so they never see any Helmet-injected tag — no amount of change inside the React component can fix this.

**Fix (infra-level, outside the React app):** Added a bot-doorway prerender service under [`prerender/`](prerender/):
- [`prerender/server.js`](prerender/server.js) — a small dependency-free Node HTTP server. For `GET /blogs/:category/:title` it looks up the blog via the same `blog/check/:shortTitle` API the frontend uses, and returns a minimal server-rendered HTML page with correct `og:title`/`og:description`/`og:image`/`twitter:*`/`article:publisher` tags (falls back to generic Hachion branding if the blog isn't found or the API call fails). Verified locally against the live API — see server output for `ethical-hacking-vs-cybersecurity` in this fix's history.
- [`prerender/nginx-bot-doorway.conf`](prerender/nginx-bot-doorway.conf) — an nginx `map` + `location` snippet that detects known crawler user-agents (Twitterbot, facebookexternalhit, LinkedInBot, WhatsApp, etc.) and proxies **only their** requests to `/blogs/:category/:title` to the prerender service; all other traffic is untouched and keeps getting the normal SPA build.

**Deployment (not done by this change — needs server/infra access):**
1. Copy `prerender/` to the hachion.co server, `npm install` isn't needed (zero deps), run `node prerender/server.js` (or `npm start` inside that folder) under pm2/systemd, listening on `127.0.0.1:4321`.
2. Add the `map` block from `nginx-bot-doorway.conf` to the `http {}` context and the commented `location` block to the `server {}` for hachion.co, before the catch-all `location /`.
3. `nginx -t && nginx -s reload`.
4. Re-validate with Twitter's Card Validator / Facebook's Sharing Debugger (they cache old results per URL, so a stale blank card may need a manual "scrape again").

### 2.4 Fallback OG/Twitter image for social crawlers (interim, code-only)

**Issue:** Deploying the prerender bot-doorway (2.3) requires server/nginx access that isn't always available immediately. Until it's deployed, blog links shared on social media show no image or title at all.

**Fix:** [public/index.html](public/index.html#L11-L23) — added `og:image`/`og:title`/`og:description` and `twitter:card`/`twitter:image`/etc. directly to the static HTML shell every route falls back to (verified the image URL, `https://www.hachion.co/industry-recognized-it-certifications.webp`, resolves with a `curl` check). Since crawlers read this raw HTML without executing JS, every shared link — blog or otherwise — now shows this one generic Hachion image/title instead of nothing.

**Trade-off:** this is a stopgap, not the real fix — every blog post shows the *same* generic image and title when shared, not its own. It's superseded by 2.3 once `prerender/` is actually deployed (react-helmet-async's per-page tags never reach crawlers either way, so this static fallback and the dynamic prerender service can coexist safely — the doorway only intercepts bot traffic on `/blogs/*`, this fallback covers everything else and covers `/blogs/*` too until the doorway is live).

### 2.5 Per-blog image, code-only (no server/nginx access needed)

**Issue:** 2.4's fallback shows the same generic Hachion image/title for every blog when shared — not each post's own image. 2.3's dynamic prerender service gives real per-blog images but needs server/nginx access to deploy.

**Fix:** [scripts/prerender-blogs.js](scripts/prerender-blogs.js) (new) — a build-time script, not a running server. After `npm run build`, it fetches every blog from the API and writes a real static file at `build/blogs/<category-slug>/<title-slug>/index.html` — a copy of the build's `index.html` shell with that specific blog's `og:title`/`og:description`/`og:image`/`twitter:*`/`og:url`/canonical baked directly into the HTML. The slug logic mirrors `BlogList.jsx`'s `handleCardClick` exactly so generated files land at the same URL the app already links to.

Why this needs no server component: nginx's existing SPA fallback (`try_files $uri $uri/ /index.html;`) serves a real file at that path if one exists, before falling back to the generic `index.html`. So for `/blogs/cyber-security/ethical-hacking-vs-cybersecurity`, nginx will find and serve `build/blogs/cyber-security/ethical-hacking-vs-cybersecurity/index.html` directly — crawlers get that blog's real tags, and real visitors get the exact same JS bundle reference so React still boots and hydrates normally on top of it. No bot user-agent detection, no extra nginx location block, no always-running Node process.

**Verified locally:** ran `npm run build` (picks up 2.4's updated `public/index.html`), then `node scripts/prerender-blogs.js build` — wrote 207 static blog pages; spot-checked two and confirmed each has its own distinct `og:image`/`<title>` matching that blog's actual data from the API (not the generic fallback).

**How to use:** `npm run build:full` (added to `package.json`) runs the build and this script together. **Must be re-run before every deploy** so newly published blogs (≈2/week, see cadence) get their own static file — this is the trade-off for not needing a server process: it's build-time, not request-time, so it goes stale if you deploy without rerunning it (falls back to 2.4's generic tags for any blog published after the last run, until the next deploy).

### 2.6 Blog image served through the app instead of nginx (uncached)

**Issue:** The blog's hero image and `og:image`/`twitter:image` used `https://api.test.hachion.co/blogs/${blog_image}`. It returns the correct file, but routed through the backend app rather than nginx directly — confirmed via response headers: `Cache-Control: no-cache, no-store, max-age=0, must-revalidate` plus Spring-style security headers (`X-Frame-Options`, `X-XSS-Protection`), the signature of an app controller serving file bytes, not a static file handler.

**Investigation:** A second, already-correctly-configured path exists on the same API host: `https://api.test.hachion.co/ uploads/prod/blogs/${blog_image}` — verified via `curl -I` to return real static-file headers (`ETag`, `Last-Modified`, `Cache-Control: public, max-age=31536000, immutable`). Nginx is already serving that folder publicly and the DB already stores just the relative path (e.g. `images/EthicalhackingVscybersecurity_CI.webp`) — exactly the recommended pattern — the frontend was simply pointed at the wrong (app-served) URL for the single-blog view. (The recent-posts sidebar list already used the correct `/ uploads/prod/blogs/` path — this was an inconsistency between the two, not a missing backend feature.)

**Fix:** Changed all three occurrences in [BlogDetails.jsx](src/Components/UserPanel/BlogDetails.jsx) (hero image + both `og:image`/`twitter:image` uses) plus the equivalent lines in [prerender/server.js](prerender/server.js) and [scripts/prerender-blogs.js](scripts/prerender-blogs.js) from `/blogs/${blog_image}` to `/ uploads/prod/blogs/${blog_image}`. Same file, same bytes, now served by nginx with proper caching — faster for visitors and for social crawlers re-fetching the image.

### 2.7 In-page social share preview card

**Ask:** show a styled preview of the share card (image, title, description) for Facebook/X/LinkedIn/WhatsApp/Gmail, updating dynamically per blog.

**Approach:** considered `react-social-media-embed` (embeds an *existing* published post by URL — not applicable, we're previewing our own unpublished-to-social content) and `link-preview-js` (scrapes og tags from a URL — needs a backend fetch to avoid CORS, unnecessary since we already have the data). Built a plain component instead: [BlogDetailComponents/SocialPreviewCard.jsx](src/Components/UserPanel/BlogDetailComponents/SocialPreviewCard.jsx) (new), styled in [Blogs.css](src/Components/UserPanel/Blogs.css) (appended), wired into [BlogDetails.jsx](src/Components/UserPanel/BlogDetails.jsx) next to the existing share icons in `.detail-right`.

Reads `title`/`description`/`image` straight from `selectedBlog` (same fields the `og:*`/`twitter:*` tags use) — no network fetch, no CORS concern, updates instantly whenever `selectedBlog` changes. A tab row switches between five platform-styled mockups (Facebook/LinkedIn: large image card; X: rounded card; WhatsApp: small thumbnail + chat-bubble style; Gmail: subject/body/link text, matching the actual `mailto`/Gmail compose text built by `shareLinks.email`). Hidden on mobile (`≤768px`) since `MobileShareButton` already has its own share sheet there.

**Verified:** `npm run build` compiles clean with the new component; `node scripts/prerender-blogs.js build` still runs correctly afterward (207 pages).

### 2.8 WebP → JPG for og:image/twitter:image (WhatsApp compatibility)

**Issue:** all blog images are WebP. Facebook/X/LinkedIn support WebP fine, but WhatsApp's link-preview crawler is well known to be unreliable with WebP — it can return a blank preview even when the tags are otherwise correct.

**Fix:** `og:image`/`twitter:image` now always point at a JPG, converted from the source WebP, while the on-page image (fetched straight from the API for actual page rendering) is untouched.
- Generic fallback: converted `public/industry-recognized-it-certifications.webp` once, checked in as `public/industry-recognized-it-certifications-social.jpg`; `public/index.html` now points its `og:image`/`twitter:image` at the JPG.
- Per-blog (build-time path): [scripts/prerender-blogs.js](scripts/prerender-blogs.js) now fetches each blog's source image, converts it with `sharp` at build time, and writes it to `build/social-images/<name>.jpg` — referenced by that blog's generated static page.
- Per-blog (request-time path): [prerender/server.js](prerender/server.js) converts on first request and caches the JPG buffer in memory, serving it back itself at `/social-images/<name>.jpg`. Needs one more nginx location (see updated `nginx-bot-doorway.conf`) proxying that path **unconditionally** — not gated by the bot-UA check — since the crawler's separate image-fetch request needs to reach it too.
- Added `sharp` as a devDependency (`package.json`) — it was previously present in `node_modules` only as an untracked transitive dependency, which would have silently broken on a clean `npm install`.

**Verified:** ran `npm run build` + `node scripts/prerender-blogs.js build` — confirmed `build/social-images/EthicalhackingVscybersecurity_CI.jpg` is a real JPEG (`760x360`), and the generated blog HTML references it. Separately started `prerender/server.js` and confirmed `GET /social-images/EthicalhackingVscybersecurity_CI.jpg` returns `200 image/jpeg`.

## Files Changed

| File | Change |
|---|---|
| `src/Components/UserPanel/NewcoursePage/NewCourseDetails.jsx` | `og:url` add `www`; `og:image` fallback |
| `src/Components/UserPanel/NewcoursePage/components/CourseBanner.jsx` | Org schema email fix; FAQ schema `.trim()` |
| `src/Components/UserPanel/BlogDetails.jsx` | UTC timezone fix for displayed blog dates (2 locations); real share-intent URLs + `via=hachionofficial` + twitter/article:publisher meta tags; canonical (non-localhost) share URL |
| `src/Components/UserPanel/BlogDetailComponents/MobileShareButton.jsx` | Real share-intent URLs + `via=hachionofficial`; canonical (non-localhost) share URL |
| `prerender/server.js`, `prerender/package.json`, `prerender/nginx-bot-doorway.conf` (new) | Bot-doorway prerender service so social crawlers see correct og/twitter tags for blog pages |
| `public/index.html` | Interim generic og/twitter fallback tags (same image/title for every route) until the prerender doorway is deployed |
| `scripts/prerender-blogs.js` (new), `package.json` (`prerender-blogs`/`build:full` scripts) | Build-time per-blog static HTML generation — real per-blog og/twitter images, no server needed, must be re-run each deploy |
| `src/Components/UserPanel/BlogDetails.jsx`, `prerender/server.js`, `scripts/prerender-blogs.js` | Blog image URL switched from app-served (`/blogs/`, uncached) to the already-correct nginx-static path (`/ uploads/prod/blogs/`, cached) |
| `src/Components/UserPanel/BlogDetailComponents/SocialPreviewCard.jsx` (new), `Blogs.css`, `BlogDetails.jsx` | In-page per-platform share preview card, built from data already on `selectedBlog` |
| `src/Components/UserPanel/BlogDetails.jsx`, `BlogDetailComponents/MobileShareButton.jsx` | Gmail share now includes the blog title (was URL-only) |
| `public/index.html`, `public/industry-recognized-it-certifications-social.jpg` (new), `scripts/prerender-blogs.js`, `prerender/server.js`, `prerender/nginx-bot-doorway.conf`, `package.json` (`sharp` devDependency) | og:image/twitter:image switched from WebP to JPG for WhatsApp compatibility |
