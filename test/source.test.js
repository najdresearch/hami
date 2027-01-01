import assert from "node:assert/strict";
import { cp, copyFile, readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { Hami as Published } from "@najdresearch/hami";

const source = new URL("../src/", import.meta.url);
const installed = new URL(".", import.meta.resolve("@najdresearch/hami"));

test("candidate SDK matches source and keeps the pinned detector modules", async () => {
  const modules = async dir => (await readdir(dir)).filter(x => x.endsWith(".js")).sort();
  const files = await modules(installed);
  assert.deepEqual(await modules(source), files);
  for (const file of files) {
    const current = await readFile(new URL(file, source), "utf8");
    const baseline = await readFile(new URL(file, installed), "utf8");
    const staged = new URL("../build/candidate/node_modules/@najdresearch/hami/", import.meta.url);
    assert.equal(current, await readFile(new URL(file, staged), "utf8"), file);
    if (file !== "index.js") assert.equal(current, baseline, file);
  }
});

test("source and npm agree with the same local assets", async () => {
  for (const asset of ["OFL.txt", "HamiSans.woff2", "cover.json", "gate-model.json",
    "gate-rules.json", "packs.json", "hami.wasm", "checksums.json"]) {
    await copyFile(new URL(asset, installed), new URL(asset, source));
  }
  await cp(new URL("model/", installed), new URL("model/", source), { recursive: true });
  const { Hami } = await import("../src/index.js");
  for (const options of [{}, { model: "pii" }, { mode: "maximum_protection", model: "pii" }, { model: "sans" }]) {
    const local = await Hami.load(options);
    const published = await Published.load(options.model === "pii" ? { ...options, model: "hami" } : options);
    for (const text of ["Email ada@example.org", "راسلني على ali@example.org",
      "My phone is +966501234567", "No address supplied."]) {
      assert.deepEqual(local.detect(text), published.detect(text));
    }
    local.close();
    published.close();
  }
});

test("the installed font carries its own license", async () => {
  const { createHash } = await import("node:crypto");
  const license = await readFile(new URL("OFL.txt", installed));
  assert.equal(createHash("sha256").update(license).digest("hex"),
    "df5143cdf3380169f2d03bf6d2cd243e85621fd097e608c3607cf7f9c9884ae6");
  assert.deepEqual(await readFile(new URL("OFL.txt", source)), license);
  await assert.rejects(readFile(new URL("../OFL.txt", source)), { code: "ENOENT" });
});
