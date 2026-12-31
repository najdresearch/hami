import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { detector,loadWasm } from "./embedded.js";
import { resolve, isAbsolute } from "node:path";
import wawoff2 from "wawoff2";
import { Engine } from "./engine.js";
import { large } from "./large.js";
export const fontURL = new URL("./HamiSans.woff2", import.meta.url);
export class Hami extends Engine {
  #batch;
  detect(text) {
    return this.#batch ? this.refine(text,this.#batch([text])[0]) : super.detect(text);
  }
  detectMany(texts) {
    return this.#batch ? this.#batch(texts).map((hits,i)=>this.refine(texts[i],hits)) : texts.map((t) => this.detect(t));
  }
  static async load(options = {}) {
    if (options.model === "hami") {
      if (options.profile !== undefined) {
        const {profile, ...base} = options;
        const engine = await this.load(base);
        const {withProfile} = await import("./profile.js");
        engine.detect = await withProfile(this, profile, engine.detect.bind(engine));
        return engine;
      }
      options = {...options,model:"large",backend:options.backend ?? (options.runtime === undefined ? "wasm" : "embedded"),runtime:options.runtime ?? fileURLToPath(new URL("./hami.wasm", import.meta.url))};
    }
    if (options.backend !== undefined) {
      const {model,backend,runtime,profile}=options;
      if (model!=="large" || profile!==undefined || !["embedded","wasm"].includes(backend)
          || typeof runtime!=="string" || !isAbsolute(runtime))
        throw Error("Provide a trusted absolute Hami Model runtime path");
      const detect=backend==="wasm" ? await loadWasm(await readFile(runtime))
        : detector(createRequire(import.meta.url)(runtime));
      const instance=await this.load({...options,backend:undefined,runtime:undefined,model:"sans"});
      instance.detect=detect;
      return instance;
    }
    let data = await readFile(fontURL);
    const meta = JSON.parse(
      await readFile(new URL("./cover.json", import.meta.url), "utf8"),
    );
    const { sha256, ids } = meta;
    if (
      createHash("sha256").update(data).digest("hex") !== sha256 ||
      !ids.length
    )
      throw new Error("Hami Sans and coverage glyphs disagree");
    if (options.profile !== undefined) {
      if (options.runtime !== undefined)
        throw new Error("Choose one profile or runtime");
      const dir = resolve(options.profile);
      if (options.model === "large")
        options = { ...options, runtime: resolve(dir, "hami") };
      else {
        data = await readFile(resolve(dir, "HamiSansTyped.woff2"));
        const spec = JSON.parse(
          await readFile(resolve(dir, "types.json"), "utf8"),
        );
        if (createHash("sha256").update(data).digest("hex") !== spec.sha256)
          throw new Error("Mismatched typed font");
        meta.typed = spec.types;
        meta.ids = [...Object.keys(spec.types).map(Number), spec.continuation];
      }
    }
    const bytes = await wawoff2.decompress(data);
    return this.fromBytes(bytes, meta, options);
  }

  static fromBytes(bytes, meta, options = {}) {
    const instance = super.fromBytes(bytes, meta, options);
    const { model = "sans", runtime } = options;
    if (model === "large") instance.#batch = large(runtime);
    else if (model !== "sans" || runtime !== undefined)
      throw new Error("Invalid model or conflicting runtime options");
    return instance;
  }
}
export {
  restrictedPayload,
  reviewMask,
  gateDetect,
  gateMask,
  inspectFields,
} from "./gate.js";

export { neuralCandidates } from "./neural.js";
export { Packs } from "./packs.js";
