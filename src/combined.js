// SPDX-License-Identifier: Apache-2.0
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { dirname } from "node:path";
import { detector, loadRawWasm } from "./embedded.js";

export function normalizeMode(mode = "balanced") {
  if (typeof mode === "string") {
    const value = mode.trim().toLowerCase().replace(/[ -]+/g, "_");
    if (value === "balanced" || value === "maximum_protection") return value;
  }
  throw TypeError("Expected balanced or maximum_protection");
}

// One local WebAssembly reactor per set of weights. Keep feature and output
// buffers inside the reactor. The only interface with Python is JSON strings.
function network(module, weights, channels) {
  const api = new WebAssembly.Instance(module).exports;
  const { buffer } = api.memory;
  const expected = channels === 1 ? 5429508 : 5430168;
  if (weights.length !== expected) throw Error("Invalid Hami network size");
  new Uint8Array(buffer, api.weights(), expected).set(weights);
  const input = new Uint32Array(buffer, api.input(), 64 * 5);
  const output = new Float32Array(buffer, api.output(), 64 * channels);
  return json => {
    const ids = JSON.parse(json);
    if (!Array.isArray(ids) || ids.length !== input.length ||
        !ids.every(id => Number.isInteger(id) && id >= 0 && id < 42126))
      throw Error("Invalid Hami features");
    input.set(ids);
    try {
      if (api.run(channels) !== 0 || !output.every(Number.isFinite))
        throw Error("Hami classifier failed");
      return JSON.stringify(Array.from(output));
    } finally {
      input.fill(0);
      output.fill(0);
    }
  };
}

async function loadFactory(archive) {
  const { loadPyodide } = await import("pyodide");
  const resolve = createRequire(import.meta.url).resolve;
  const { info } = JSON.parse(await readFile(resolve("pyodide/pyodide-lock.json"), "utf8"));
  const py = await loadPyodide({
    indexURL: dirname(resolve("pyodide")),
    // All imports come from the installed standard library and Hami archive.
    // An empty package index prevents any fallback package downloads.
    lockFileContents: { info, packages: {} },
    packages: [],
    jsglobals: {},
    stdin: () => null,
    stdout: () => {},
    stderr: () => {},
  });
  py.FS.writeFile("/hami-runtime.zip", archive);
  return py.runPython(`
import sys
sys.path.insert(0, "/hami-runtime.zip")
from hami_core import make_detector
make_detector
`);
}

async function initialize() {
  const hashes = JSON.parse(await readFile(new URL("./checksums.json", import.meta.url), "utf8"));
  async function asset(name) {
    const bytes = await readFile(new URL(name, import.meta.url));
    if (createHash("sha256").update(bytes).digest("hex") !== hashes[name])
      throw Error("Hami Model asset checksum mismatch: " + name);
    return bytes;
  }
  const [published, rc1, mod, multi, ar, factory] = await Promise.all([
    asset("hami.wasm").then(loadRawWasm),
    asset("model/rc1.wasm").then(loadRawWasm),
    asset("model/network.wasm").then(bytes => WebAssembly.compile(bytes)),
    asset("model/multi.bin"),
    asset("model/ar.bin"),
    asset("model/runtime.zip").then(loadFactory),
  ]);
  return { published, rc1, multi: network(mod, multi, 6), ar: network(mod, ar, 1), factory };
}

// Share only the immutable inference setup, never message mappings. Inference
// is synchronous, so a worker cannot interleave calls into a reactor.
let loading;
let cached;
async function runtime() {
  const live = cached?.deref();
  if (live) return live;
  if (!loading) {
    loading = initialize().then(value => {
      cached = new WeakRef(value);
      return value;
    }).finally(() => { loading = undefined; });
  }
  return loading;
}

export async function loadCombined(mode) {
  const core = await runtime();
  const engine = core.factory(core.published, core.rc1, core.multi, core.ar,
                              mode === "maximum_protection");
  return {
    mode,
    // Keep the shared runtime live only while at least one instance uses it.
    core,
    detect: detector(text => {
      if (Buffer.byteLength(text) > 1048576) throw RangeError("Message exceeds 1 MiB");
      try {
        // Never interpolate message text into Python code or interpreter globals.
        return engine.detect_json(text);
      } catch {
        // Do not forward a Python traceback that could include private values.
        throw Error("Hami Model detection failed");
      }
    }),
    close() { engine.destroy(); },
  };
}
