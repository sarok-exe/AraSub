const fs = require("fs");
const path = require("path");
const JavaScriptObfuscator = require("javascript-obfuscator");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const DIST = path.join(ROOT, "dist");

const NON_JS_EXTS = new Set([".html", ".css", ".png", ".json"]);

function cleanDir(dir) {
  if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true });
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function walk(dir, callback) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, callback);
    else callback(full);
  }
}

function obfuscateFile(filePath, config) {
  const code = fs.readFileSync(filePath, "utf8");
  const result = JavaScriptObfuscator.obfuscate(code, config);
  return result.getObfuscatedCode();
}

function build() {
  console.log("=== AraSub Build ===\n");

  // 1. Clean dist
  console.log(" Cleaning dist/ …");
  cleanDir(DIST);

  // 2. Copy manifest.json
  console.log(" Copying manifest.json …");
  copyFile(path.join(ROOT, "manifest.json"), path.join(DIST, "manifest.json"));

  // 3. Copy assets/
  const assetsSrc = path.join(ROOT, "assets");
  const assetsDst = path.join(DIST, "assets");
  if (fs.existsSync(assetsSrc)) {
    console.log(" Copying assets/ …");
    walk(assetsSrc, (f) => {
      const rel = path.relative(assetsSrc, f);
      copyFile(f, path.join(assetsDst, rel));
    });
  }

  // 4. Copy non-JS + obfuscate JS from src/
  const obfuscatorConfig = JSON.parse(
    fs.readFileSync(path.join(ROOT, "obfuscator.config.json"), "utf8"),
  );

  console.log(" Processing src/ …");
  walk(SRC, (f) => {
    const rel = path.relative(SRC, f);
    const ext = path.extname(f);
    const dst = path.join(DIST, "src", rel);

    if (ext === ".js") {
      console.log(`   obfuscate  ${rel}`);
      const obfuscated = obfuscateFile(f, obfuscatorConfig);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, obfuscated, "utf8");
    } else if (NON_JS_EXTS.has(ext)) {
      console.log(`   copy      ${rel}`);
      copyFile(f, dst);
    }
  });

  // 5. Summary
  let jsCount = 0;
  let otherCount = 0;
  walk(DIST, (f) => {
    if (f.endsWith(".js")) jsCount++;
    else otherCount++;
  });

  console.log(`\n Done. Output: dist/ (${jsCount} JS files, ${otherCount} other files)`);
}

build();
