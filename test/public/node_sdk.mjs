import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Hami } from "@najdresearch/hami";

const fixtures = JSON.parse(readFileSync(new URL("./fixtures.json", import.meta.url), "utf8"));
const engine = await Hami.load();
for (const { id, text, expected } of fixtures) {
  const detected = engine.detect(text).map(({ type, start, end }) => [type, text.slice(start, end)]);
  assert.deepEqual(detected.sort(), Object.entries(expected).sort(), id);
  const session = engine.prepare(text, "spoof");
  if (detected.length) {
    assert.ok(Object.values(expected).every(value => !session.text.includes(value)), id);
  } else {
    assert.equal(session.text, text, id);
  }
  assert.equal(session.restore(session.text), text, id);
  console.log(id, "detection, spoofing and restoration passed");
}
