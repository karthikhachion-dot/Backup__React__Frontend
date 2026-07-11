// Pre-compresses eligible build/ assets with both Brotli and Gzip, writing
// <file>.br and <file>.gz alongside each original. Nginx (or any static
// host that supports gzip_static/brotli_static) then serves the
// pre-compressed file directly instead of compressing on the fly on every
// request — this is what actually fixes "compression is only ~5%": most
// static hosts only compress a handful of MIME types by default and skip
// anything they don't recognize or that's above/below their size
// thresholds, whereas this compresses every eligible file in the build
// exactly once, at build time.
//
// Uses Node's built-in zlib — no new dependency.
//
// Usage: node scripts/compress-build.js   (after npm run build)

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const BUILD_DIR = path.resolve(__dirname, "..", "build");

// Compress these — all are text-based and compress well (60-90% smaller).
const COMPRESSIBLE_EXTENSIONS = new Set([
  ".html", ".css", ".js", ".json", ".xml", ".svg", ".txt",
  ".woff", // .woff2 is already DEFLATE-compressed internally; recompressing
           // it yields negligible-to-negative savings, so it's deliberately
           // excluded (see COMPRESSED_ALREADY below).
]);

// Never touch these — already compressed at the format level; running
// gzip/brotli over them wastes CPU for ~0% (sometimes negative) savings.
const COMPRESSED_ALREADY = new Set([
  ".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".ico",
  ".mp4", ".webm", ".zip", ".pdf", ".woff2",
  ".br", ".gz", ".map", // sourcemaps: large, but not served to browsers directly
]);

const MIN_SIZE_BYTES = 1024; // below this, compression overhead isn't worth it

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function main() {
  if (!fs.existsSync(BUILD_DIR)) {
    console.error("No build/ found — run npm run build first.");
    process.exit(1);
  }

  const files = walk(BUILD_DIR).filter((f) => {
    const ext = path.extname(f).toLowerCase();
    if (COMPRESSED_ALREADY.has(ext)) return false;
    if (!COMPRESSIBLE_EXTENSIONS.has(ext)) return false;
    return fs.statSync(f).size >= MIN_SIZE_BYTES;
  });

  let totalOriginal = 0;
  let totalBrotli = 0;
  let totalGzip = 0;
  const rows = [];

  for (const file of files) {
    const input = fs.readFileSync(file);
    const brotli = zlib.brotliCompressSync(input, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: input.length,
      },
    });
    const gzip = zlib.gzipSync(input, { level: 9 });

    fs.writeFileSync(`${file}.br`, brotli);
    fs.writeFileSync(`${file}.gz`, gzip);

    totalOriginal += input.length;
    totalBrotli += brotli.length;
    totalGzip += gzip.length;
    rows.push({
      file: path.relative(BUILD_DIR, file),
      original: input.length,
      brotli: brotli.length,
      gzip: gzip.length,
    });
  }

  rows.sort((a, b) => b.original - a.original);
  console.log(`Compressed ${rows.length} files:\n`);
  console.log("Original    Brotli (saved)      Gzip (saved)        File");
  for (const r of rows.slice(0, 25)) {
    const brPct = (100 * (1 - r.brotli / r.original)).toFixed(0);
    const gzPct = (100 * (1 - r.gzip / r.original)).toFixed(0);
    console.log(
      `${(r.original / 1024).toFixed(1).padStart(8)} KB  ` +
      `${(r.brotli / 1024).toFixed(1).padStart(8)} KB (-${brPct}%)  ` +
      `${(r.gzip / 1024).toFixed(1).padStart(8)} KB (-${gzPct}%)  ` +
      r.file
    );
  }
  if (rows.length > 25) console.log(`  ... and ${rows.length - 25} more files`);

  const brTotalPct = (100 * (1 - totalBrotli / totalOriginal)).toFixed(1);
  const gzTotalPct = (100 * (1 - totalGzip / totalOriginal)).toFixed(1);
  console.log(`\nTotal original: ${(totalOriginal / 1024 / 1024).toFixed(2)} MB`);
  console.log(`Total Brotli:   ${(totalBrotli / 1024 / 1024).toFixed(2)} MB (${brTotalPct}% smaller)`);
  console.log(`Total Gzip:     ${(totalGzip / 1024 / 1024).toFixed(2)} MB (${gzTotalPct}% smaller)`);

  fs.writeFileSync(
    path.join(__dirname, "..", "compression-report.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), totalOriginal, totalBrotli, totalGzip, files: rows }, null, 2)
  );
  console.log("\nFull report written to compression-report.json");
  console.log(
    "\nServer-side: point nginx's gzip_static/brotli_static at these .gz/.br\n" +
    "files (see seo/hachion/assets/nginx-recommended.conf) so it serves them\n" +
    "directly instead of compressing on every request."
  );
}

main();
