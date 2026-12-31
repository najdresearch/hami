import { readFileSync, existsSync } from "node:fs";
const local = new URL("./packs.json", import.meta.url);
const spec = JSON.parse(
  readFileSync(
    existsSync(local)
      ? local
      : new URL("../python/hami/packs.json", import.meta.url),
    "utf8",
  ),
);
export default spec;
