/* Rebuilds island-survivor.html: one self-contained file with CSS and the
   bundled game inlined, so it runs by double-clicking (no server needed). */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

let out = read("index.html");
const css = read("css/style.css");
const js = read("js/game.bundle.js");

/* IMPORTANT: use a replacer function, never a replacement string.
   In a replacement string `$$` means a literal `$`, so code containing `$$`
   (like the `$$` query helper) would be silently corrupted. */
out = out.replace(
  /<link rel="stylesheet" href="css\/style\.css" \/>/,
  () => `<style>\n${css}\n</style>`,
);
out = out.replace(
  /<script type="module" src="js\/main\.js"><\/script>/,
  () => `<script>\n${js}\n</script>`,
);

if (out.includes('src="js/main.js"') || out.includes('href="css/style.css"')) {
  throw new Error("Standalone build still references external files.");
}
if (!out.includes("class Game") || !out.includes("class UI")) {
  throw new Error("Standalone build is missing the bundled game code.");
}
/* Guard against replacement-string corruption: both query helpers must survive. */
if (!out.includes("document.querySelector(sel)") || !out.includes("document.querySelectorAll(sel)")) {
  throw new Error("Standalone build corrupted the inlined script (query helpers missing).");
}

fs.writeFileSync(path.join(ROOT, "island-survivor.html"), out);
console.log(`island-survivor.html written (${(out.length / 1024).toFixed(0)} KB)`);
