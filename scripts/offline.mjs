import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const files = (await readdir("dist", { recursive: true, withFileTypes: true }))
  .filter(
    (f) =>
      f.isFile() && !["sw.js", "LICENSES.txt", ".nojekyll"].includes(f.name),
  )
  .map((f) => (f.parentPath + "/" + f.name).replaceAll("\\", "/").slice(5))
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(await readFile("dist/" + f));
const version = hash.digest("hex").slice(0, 16);
const source = await readFile("scripts/worker.js", "utf8");
await writeFile(
  "dist/sw.js",
  'const version="' +
    version +
    '", files=' +
    JSON.stringify(files) +
    ";\n" +
    source,
);
await writeFile("dist/.nojekyll", "");
