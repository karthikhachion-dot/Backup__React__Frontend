# Hachion.co — Ongoing Maintenance & Monitoring

## Deployment checklist (run before every deploy)

1. `npm run build:full` — this alone runs: copy robots.txt → build → prerender all public routes → regenerate sitemap → validate the build. If any step fails, do not deploy.
2. Check the `validate:build` output at the end of `build:full` for `FAIL` lines — these are hard blockers (mismatched robots.txt, broken sitemap, bundle regression).
3. Spot-check 2–3 pages in `build/` with `View Source` (not DevTools Elements) to confirm real content is present, not a loading skeleton.
4. Deploy `build/` as usual — no server config changes needed for routing (existing SPA fallback already serves prerendered pages correctly).

## Weekly checklist

- [ ] Re-run `npm run build:full` if any blog/course/workshop content was published this week, so the sitemap and prerendered pages stay current.
- [ ] `npm run audit:seo` — check for new pages missing title/description/canonical.
- [ ] Skim Google Search Console's Coverage report for new crawl errors.

## Monthly checklist

- [ ] Run Google Lighthouse (Mobile + Desktop) against the live homepage, a blog post, and a course page. Record LCP, CLS, INP, FCP, TBT, TTI for each.
- [ ] Run PageSpeed Insights on the same 3 URLs — compare Field Data (real users) vs Lab Data.
- [ ] Check Google Search Console: Core Web Vitals report, any new "Excluded" reasons, sitemap processing status.
- [ ] `npm run bundle:size` — compare against the saved baseline; investigate any unexplained growth.
- [ ] `npm run audit:a11y` — check for new accessibility regressions.
- [ ] `npx depcheck` — check for newly-orphaned dependencies after any feature work.

## Quarterly checklist

- [ ] Review and update `bundle-size-baseline.json` (`npm run bundle:size -- --save`) if legitimate growth has accumulated.
- [ ] Re-run the image audit — check for newly-added large PNG/JPEG assets that should be WebP.
- [ ] Review `seo/hachion/assets/robots.txt` against current site structure — any new admin/private routes need a `Disallow` entry.
- [ ] Dependency updates: `npm outdated`, review and upgrade non-breaking updates; test thoroughly before upgrading anything with a major version bump.
- [ ] Full WebPageTest run (multiple locations/connection speeds) for a more realistic picture than Lighthouse's single lab environment.

## Annual checklist

- [ ] Full accessibility audit with a real tool (axe DevTools / WAVE), not just the mechanical checks in `scripts/audit-accessibility.js`.
- [ ] Security review: confirm HSTS/CSP/security headers are still correctly applied at the server level (this repo can't verify server-side headers directly).
- [ ] Re-evaluate whether `react-world-flags` (or any other heavy dependency) is still justified, or if a lighter alternative has emerged.
- [ ] Review whether the CRA architecture itself still fits — if performance/SEO requirements outgrow what pre-rendering can deliver, a true SSR framework migration becomes worth the cost (see prior report's "further reducing CSR" section).

## What to monitor, and where

| Metric | Tool | Why |
|---|---|---|
| LCP, CLS, INP | PageSpeed Insights (Field Data), Search Console Core Web Vitals | Real-user data — most representative of actual visitor experience |
| FCP, TBT, TTI | Lighthouse (Lab Data) | Consistent, repeatable, good for catching regressions between deploys |
| Crawl errors, coverage | Google Search Console | Catches indexing problems this repo's tooling can't see (actual Googlebot behavior) |
| Bundle size | `npm run bundle:size` | Catches regressions immediately, in CI, before they reach production |
| Broken links, missing SEO tags | `npm run validate:build`, `npm run audit:seo` | Catches structural issues on the actual generated output |
