// Writes the list of built files into the service worker.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const root = "dist/client";
const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const paths = walk(root).filter((p) => !p.endsWith("sw.js"));
const hash = createHash("sha256");
for (const p of paths.sort()) hash.update(p).update(readFileSync(p));
const files = paths.map((p) => "/" + relative(root, p).replaceAll("\\", "/"));

const sw = join(root, "sw.js");
const source = readFileSync(sw, "utf8")
  .replace('const VERSION = "dev";', `const VERSION = "${hash.digest("hex").slice(0, 12)}";`)
  .replace("const FILES = [];", `const FILES = ${JSON.stringify(files)};`);
if (source.includes('"dev"')) throw new Error("sw.js placeholders were not found");
writeFileSync(sw, source);
console.log(`Service worker caches ${files.length} files`);
