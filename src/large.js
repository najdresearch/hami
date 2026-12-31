import { spawnSync } from "node:child_process";
import { isAbsolute } from "node:path";
import { types } from "./spoof.js";

function parse(text, spans) {
  if (!Array.isArray(spans)) throw new Error();
  const offsets = [0];
  for (const c of text) offsets.push(offsets.at(-1) + c.length);
  let cursor = 0;
  return spans.map((row) => {
    if (!Array.isArray(row) || row.length !== 3) throw new Error();
    const [a, b, type] = row;
    if (
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      a < cursor ||
      b <= a ||
      b >= offsets.length ||
      !types.has(type)
    )
      throw new Error();
    cursor = b;
    const start = offsets[a],
      end = offsets[b];
    return { start, end, type, text: text.slice(start, end) };
  });
}

export function large(runtime = process.env.HAMI_LARGE_PATH) {
  if (typeof runtime !== "string" || !isAbsolute(runtime))
    throw new Error("Provide an absolute path to the Hami Model executable");
  function batch(texts) {
    if (!Array.isArray(texts) || texts.length > 256)
      throw new Error("Expected an array of up to 256 messages");
    if (!texts.length) return [];
    const frames = [];
    let bytes = 0;
    for (const text of texts) {
      if (typeof text !== "string" || /[\ud800-\udfff]/u.test(text))
        throw new TypeError("Expected a valid Unicode string");
      const raw = Buffer.from(text);
      bytes += raw.length + 4;
      if (bytes > 2 ** 20 + 4) throw new Error("Large batch exceeds 1 MiB");
      const header = Buffer.alloc(4);
      header.writeUInt32LE(raw.length);
      frames.push(header, raw);
    }
    try {
      const run = spawnSync(runtime, ["--batch"], {
        input: Buffer.concat(frames),
        env: {},
        timeout: 10000,
        killSignal: "SIGKILL",
        maxBuffer: 64 * 1024 * 1024,
      });
      if (run.error || run.status !== 0) throw new Error();
      const lines = run.stdout.toString("utf8").split("\n");
      if (lines.length !== texts.length + 1 || lines.pop() !== "")
        throw new Error();
      return texts.map((t, i) => parse(t, JSON.parse(lines[i])));
    } catch {
      throw new Error("Hami Model detection failed");
    }
  }
  const [empty, badge] = batch(["", "Badge: X-345"]);
  if (
    empty.length ||
    badge.length !== 1 ||
    badge[0].type !== "EMPLOYEE_ID" ||
    badge[0].text !== "X-345"
  )
    throw new Error("Incompatible Hami Model executable");
  return batch;
}
