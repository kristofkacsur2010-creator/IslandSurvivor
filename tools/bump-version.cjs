#!/usr/bin/env node
/* Bumps VERSION in js/config.js and prepends a CHANGELOG entry.
   Usage:
     node tools/bump-version.cjs fix      "Fixed campfire placement"
     node tools/bump-version.cjs improve  "Clearer crafting costs"
     node tools/bump-version.cjs content  "Added fishing rod"   (+0.1)
     node tools/bump-version.cjs item|recipe|building|animal|system "…"
     add --dry-run to preview without writing.
*/
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const CONFIG = path.join(ROOT, "js/config.js");
const CHANGELOG = path.join(ROOT, "CHANGELOG.md");
const README = path.join(ROOT, "README.md");

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const clean = args.filter((a) => a !== "--dry-run");
const kind = (clean[0] || "").toLowerCase();
const note = clean.slice(1).join(" ").trim();

const SMALL = new Set(["fix", "bug", "improve", "improvement", "small", "patch"]);
const LARGE = new Set(["content", "item", "items", "recipe", "building", "animal", "enemy", "system"]);
if (!SMALL.has(kind) && !LARGE.has(kind)) {
  console.error("Usage: node tools/bump-version.cjs <fix|improve|item|recipe|building|animal|system> \"note\" [--dry-run]");
  process.exit(1);
}
if (!note) {
  console.error("A changelog note is required, e.g.: node tools/bump-version.cjs fix \"Fixed campfire placement\"");
  process.exit(1);
}

const config = fs.readFileSync(CONFIG, "utf8");
const match = /export const VERSION = "(\d+)\.(\d{2})v";/.exec(config);
if (!match) {
  console.error("Could not find `export const VERSION = \"x.yyv\";` in js/config.js");
  process.exit(1);
}

let major = Number(match[1]);
let minor = Number(match[2]);
minor += SMALL.has(kind) ? 1 : 10;
while (minor >= 100) {
  major += 1;
  minor -= 100;
}
const next = `${major}.${String(minor).padStart(2, "0")}v`;
const today = new Date().toISOString().slice(0, 10);
const title = note.charAt(0).toUpperCase() + note.slice(1).replace(/\.$/, "");
const heading = SMALL.has(kind) ? "Fixed" : "Added";

console.log(`${match[1]}.${match[2]}v  →  ${next}   (${kind === "fix" ? "bug fix" : LARGE.has(kind) ? "content" : "improvement"})`);

const entry = `## ${next} — ${today} — ${title}\n\n### ${heading}\n\n- ${title}\n\n---\n\n`;
let changelog = fs.readFileSync(CHANGELOG, "utf8");
changelog = changelog.replace(/Current version: \*\*.*?\*\*/, `Current version: **${next}**`);
changelog = changelog.replace(/\n---\n\n/, `\n---\n\n${entry}`);

let readme = fs.readFileSync(README, "utf8");
readme = readme.replace(/\*\*Current version: .*?\*\*/, `**Current version: ${next}**`);

if (dryRun) {
  console.log("\n--- dry run, nothing written ---\n");
  console.log(entry);
  process.exit(0);
}

fs.writeFileSync(CONFIG, config.replace(match[0], `export const VERSION = "${next}";`));
fs.writeFileSync(CHANGELOG, changelog);
fs.writeFileSync(README, readme);
console.log(`\nUpdated js/config.js, CHANGELOG.md and README.md.`);
console.log(`Next: npm run build && npm test`);
