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

## Files Changed

| File | Change |
|---|---|
| `src/Components/UserPanel/NewcoursePage/NewCourseDetails.jsx` | `og:url` add `www`; `og:image` fallback |
| `src/Components/UserPanel/NewcoursePage/components/CourseBanner.jsx` | Org schema email fix; FAQ schema `.trim()` |
| `src/Components/UserPanel/BlogDetails.jsx` | UTC timezone fix for displayed blog dates (2 locations) |
