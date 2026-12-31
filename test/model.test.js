// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import test from "node:test";
import { Hami } from "@najdresearch/hami";

const examples = [
  ["Email ada@example.org", "ada@example.org"],
  ["راسلني على ali@example.org", "ali@example.org"],
  ["My phone is +966501234567", "501234567"],
  ["📦 Sales lead: أحمد السالم، email: qa@example.org", "qa@example.org"],
];

test("offline model modes, synchronous offsets and reversible sessions", async t => {
  const fetch = t.mock.method(globalThis, "fetch", () => { throw Error("Network disabled"); });
  const [balanced, explicit, maximum] = await Promise.all([
    Hami.load(),
    Hami.load({ model: "hami", mode: "balanced" }),
    Hami.load({ mode: "Maximum Protection" }),
  ]);
  t.after(() => [balanced, explicit, maximum].forEach(engine => engine.close()));
  assert.equal(balanced.mode, "balanced");
  assert.equal(maximum.mode, "maximum_protection");
  const messages = examples.map(([message]) => message);
  assert.deepEqual(balanced.detectMany(messages), explicit.detectMany(messages));
  for (const engine of [balanced, maximum]) {
    assert.deepEqual(engine.detect(""), []);
    assert.deepEqual(engine.detectMany(messages), messages.map(x => engine.detect(x)));
    for (const [message, secret] of examples) {
      const hits = engine.detect(message);
      assert.ok(hits.some(hit => hit.text.includes(secret)));
      for (const hit of hits) {
        assert.equal(message.slice(hit.start, hit.end), hit.text);
      }
      assert.ok(!engine.mask(message).includes(secret));
      assert.ok(!engine.remove(message).includes(secret));
      for (const strategy of ["mask", "spoof"]) {
        const session = engine.prepare(message, strategy);
        try {
          assert.ok(!session.text.includes(secret));
          assert.equal(session.restore("OK " + session.text), "OK " + message);
          assert.throws(() => JSON.stringify(session), /cannot be serialized/);
        } finally {
          session.close();
        }
        assert.throws(() => session.restore("test"), /closed/);
      }
    }
    for (const bad of [null, "\ud800", "\udc00", "a".repeat(1048577)])
      assert.throws(() => engine.detect(bad), /Invalid Unicode/);
    assert.throws(() => engine.detect("س".repeat(524289)), /exceeds/);
  }
  const a = balanced.prepare(messages[0]), b = maximum.prepare(messages[0]);
  assert.throws(() => a.restore(b.text), /Unknown mask reference/);
  a.close();
  b.close();
  balanced.close();
  assert.throws(() => balanced.detect(messages[0]), /closed/);
  assert.ok(maximum.detect(messages[0]).length);
  assert.equal(fetch.mock.callCount(), 0);
});

test("accepted spellings, explicit Sans and invalid configuration", async () => {
  for (const mode of ["maximum-protection", "maximum_protection"]) {
    const engine = await Hami.load({ mode });
    assert.equal(engine.mode, "maximum_protection");
    engine.close();
  }
  const sans = await Hami.load({ model: "sans" });
  assert.equal(sans.detect("Email test@example.org")[0].type, "EMAIL");
  sans.close();
  await assert.rejects(Hami.load({ model: "sans", mode: "balanced" }), /bundled/);
  for (const mode of [null, false, "", "max_protection", "unknown"])
    await assert.rejects(Hami.load({ mode }), /balanced/);
});
