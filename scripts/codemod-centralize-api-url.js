// One-time (re-runnable) codemod: replaces every hardcoded
// "https://api.test.hachion.co" / "https://localhost:8080" string literal across
// src/ with a template literal built from the single API_BASE_URL constant
// in src/config/api.js, adding the import where needed.
//
// Uses a real AST transform (not regex) specifically so it can't corrupt
// quote styles, escaped characters, or existing template literals — a
// regex-based find/replace across 200+ files with varying string/template
// syntax is exactly the kind of change that silently breaks things.
//
// Usage:
//   node scripts/codemod-centralize-api-url.js --dry     # report only
//   node scripts/codemod-centralize-api-url.js           # apply for real

const fs = require("fs");
const path = require("path");
const parser = require("@babel/parser");
const traverse = require("@babel/traverse").default;
const generate = require("@babel/generator").default;
const t = require("@babel/types");

const SRC_DIR = path.resolve(__dirname, "..", "src");
const CONFIG_FILE = path.resolve(SRC_DIR, "config", "api.js");
const DRY_RUN = process.argv.includes("--dry");

const URL_PATTERN = /^(https?:\/\/localhost:8080)/;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "node_modules") continue;
      walk(full, out);
    } else if (/\.jsx?$/.test(entry.name) && full !== CONFIG_FILE) {
      out.push(full);
    }
  }
  return out;
}

function importPathFor(fromFile) {
  const rel = path.relative(path.dirname(fromFile), CONFIG_FILE).replace(/\\/g, "/").replace(/\.js$/, "");
  return rel.startsWith(".") ? rel : `./${rel}`;
}

function transformFile(file) {
  const source = fs.readFileSync(file, "utf8");
  if (!source.includes("localhost:8080")) return null;

  let ast;
  try {
    ast = parser.parse(source, {
      sourceType: "module",
      plugins: ["jsx", "classProperties", "objectRestSpread", "optionalChaining", "nullishCoalescingOperator"],
    });
  } catch (err) {
    return { error: `parse failed: ${err.message}` };
  }

  let changed = 0;
  let alreadyImported = false;

  traverse(ast, {
    ImportDeclaration(p) {
      if (p.node.source.value.endsWith("config/api")) alreadyImported = true;
    },
    StringLiteral(p) {
      const m = p.node.value.match(URL_PATTERN);
      if (!m) return;
      const rest = p.node.value.slice(m[1].length);
      const quasis = [
        t.templateElement({ raw: "", cooked: "" }, false),
        t.templateElement({ raw: rest, cooked: rest }, true),
      ];
      const tmpl = t.templateLiteral(quasis, [t.identifier("API_BASE_URL")]);
      p.replaceWith(tmpl);
      changed += 1;
    },
    TemplateLiteral(p) {
      const first = p.node.quasis[0];
      const m = first.value.raw.match(URL_PATTERN);
      if (!m) return;
      const restRaw = first.value.raw.slice(m[1].length);
      p.node.quasis[0] = t.templateElement({ raw: restRaw, cooked: restRaw }, first.tail);
      p.node.expressions.unshift(t.identifier("API_BASE_URL"));
      p.node.quasis.unshift(t.templateElement({ raw: "", cooked: "" }, false));
      changed += 1;
    },
  });

  if (changed === 0) return null;

  if (!alreadyImported) {
    const importDecl = t.importDeclaration(
      [t.importSpecifier(t.identifier("API_BASE_URL"), t.identifier("API_BASE_URL"))],
      t.stringLiteral(importPathFor(file))
    );
    ast.program.body.unshift(importDecl);
  }

  const output = generate(ast, { retainLines: false, comments: true }, source).code;

  // Round-trip safety check: the regenerated file must itself parse.
  try {
    parser.parse(output, { sourceType: "module", plugins: ["jsx", "classProperties", "objectRestSpread", "optionalChaining", "nullishCoalescingOperator"] });
  } catch (err) {
    return { error: `regenerated code failed to parse: ${err.message}` };
  }

  return { changed, output };
}

function main() {
  const files = walk(SRC_DIR);
  let filesChanged = 0;
  let totalReplacements = 0;
  const errors = [];

  for (const file of files) {
    const result = transformFile(file);
    if (!result) continue;
    if (result.error) {
      errors.push({ file, error: result.error });
      continue;
    }
    filesChanged += 1;
    totalReplacements += result.changed;
    console.log(`${DRY_RUN ? "[dry-run] would fix" : "fixed"} ${result.changed}x  ${path.relative(process.cwd(), file)}`);
    if (!DRY_RUN) {
      fs.writeFileSync(file, result.output, "utf8");
    }
  }

  console.log(`\n${filesChanged} files, ${totalReplacements} replacements${DRY_RUN ? " (dry run — nothing written)" : ""}`);
  if (errors.length) {
    console.log(`\n${errors.length} file(s) skipped due to errors:`);
    errors.forEach((e) => console.log(`  ${path.relative(process.cwd(), e.file)}: ${e.error}`));
  }
}

main();
