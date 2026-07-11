# Image Compression — 2026-07-01

## What changed

20 images were re-encoded in place (same filenames, same formats, same relative
paths) to reduce page weight. No code changes were required since filenames
were preserved.

Tool used: `sharp` (installed with `npm install --no-save sharp`, so it was
never added to `package.json` / `package-lock.json` — it only exists in
`node_modules` locally right now and is not part of the committed dependency
tree).

## Method

- Any image wider than **1920px** was downscaled to 1920px (aspect ratio
  preserved). Only `enrollmentformbg.jpg` (4096px), `cer.png` (2315px), and
  `request_batch_banner.png` (2732px) were wide enough to trigger this.
- JPEGs: re-encoded with `mozjpeg`, quality 75.
- PNGs: re-encoded as palette-based lossy PNG, quality 75, compression level 9.
- Each file was only overwritten if the result was smaller than the original
  (write-to-temp + rename, to avoid partial writes).

## Files modified

| File | Before | After | Savings |
|---|---|---|---|
| public/enrollmentformbg.jpg | 6349 KB | 126 KB | 98% |
| public/instructor.png | 4613 KB | 1626 KB | 65% |
| src/Assets/images/banner-hero.png | 2595 KB | 688 KB | 73% |
| public/request_batch_banner.png | 1806 KB | 269 KB | 85% |
| public/cer.png | 1231 KB | 278 KB | 77% |
| public/Certificate_Of_Hachion.jpg | 1030 KB | 217 KB | 79% |
| public/img1.png | 882 KB | 261 KB | 70% |
| public/Image-3.png | 388 KB | 112 KB | 71% |
| public/Image-4.png | 383 KB | 91 KB | 76% |
| public/Image-5.png | 438 KB | 118 KB | 73% |
| public/Image-6.png | 562 KB | 189 KB | 66% |
| public/Image-7.png | 417 KB | 101 KB | 76% |
| public/Image-8.png | 547 KB | 157 KB | 71% |
| public/Image-9.png | 459 KB | 146 KB | 68% |
| public/Image-10.png | 536 KB | 161 KB | 70% |
| public/login_pop.png | 524 KB | 149 KB | 72% |
| public/img2.png | 277 KB | 96 KB | 65% |
| public/img3.png | 407 KB | 133 KB | 67% |
| public/welcome-hachion.png | 300 KB | 87 KB | 71% |
| public/crash-course.png | 240 KB | 29 KB | 88% |

**Total: 23.42 MB → 4.92 MB (79% smaller)**

Visually spot-checked `enrollmentformbg.jpg` and `instructor.png` after
compression — both render correctly with no corruption or visible artifacts.

## Not done (out of scope by choice)

- Smaller images already under ~200KB (icons, logos, etc.) were left
  untouched.
- No WebP conversion was performed — that would require updating every
  `<img src>` / import reference across `src/` and `public/`, which was
  explicitly deferred.
- `sharp` was not added as a permanent devDependency. If image compression
  needs to be re-run later, reinstall it with
  `npm install --no-save sharp` (or add it properly to `package.json` if this
  becomes a recurring build step).

## Also discussed this session (no repo changes made)

- **Meta/Facebook Pixel**: Pixel ID `1402589495256753` was identified, but the
  edit to `public/index.html` to add the base `fbq` script was rejected before
  saving. Not installed.
- **HTTP/2**: No nginx/server config lives in this repo (frontend-only repo);
  guidance was given for enabling HTTP/2 on nginx/Cloudflare/Apache/IIS but no
  files were changed.
