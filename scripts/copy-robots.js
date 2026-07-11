// Copies the canonical robots.txt (maintained at seo/hachion/assets/robots.txt)
// into public/, so CRA picks it up automatically both in dev (`npm start`
// serves public/ directly) and in production (`react-scripts build` copies
// everything in public/ into build/ verbatim).
//
// Wired into package.json as "prestart" and "prebuild" so this always runs
// automatically before `npm start` / `npm run build` — the seo/ file is the
// single source of truth; public/robots.txt is a generated copy, never
// hand-edited.

const fs = require("fs");
const path = require("path");

const SOURCE = path.resolve(__dirname, "..", "seo", "hachion", "assets", "robots.txt");
const DEST = path.resolve(__dirname, "..", "public", "robots.txt");

if (!fs.existsSync(SOURCE)) {
  console.error(`[copy-robots] source not found: ${SOURCE}`);
  process.exit(1);
}

fs.copyFileSync(SOURCE, DEST);
console.log(`[copy-robots] copied ${path.relative(process.cwd(), SOURCE)} -> ${path.relative(process.cwd(), DEST)}`);
