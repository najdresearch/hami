import assert from "node:assert/strict";
import test from "node:test";
import { Hami } from "@najdresearch/hami";

const cases = [
  ["Email ada@example.org", "ada@example.org"],
  ["راسلني على ali@example.org", "ali@example.org"],
  ["My phone is +966501234567", "501234567"],
];

test("Hami Model handles English, Arabic and a Saudi number", async () => {
  const engine = await Hami.load({ model: "hami" });
  const messages = cases.map(([message]) => message);
  assert.deepEqual(engine.detectMany(messages), messages.map(x => engine.detect(x)));
  for (const [message, secret] of cases) {
    assert.ok(engine.detect(message).length);
    for (const mode of ["mask", "spoof"]) {
      const session = engine.prepare(message, mode);
      assert.ok(!session.text.includes(secret));
      assert.equal(session.restore(session.text), message);
      assert.equal(session.restore("OK " + session.text), "OK " + message);
    }
  }
});

test("the default detector is Balanced", async () => {
  const engine = await Hami.load();
  assert.equal(engine.mode, "balanced");
  assert.ok(engine.detect(cases[0][0]).length);
  engine.close();
});
