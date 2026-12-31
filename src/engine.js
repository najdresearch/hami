import { contextualSpans } from "./address.js";
import { addressAlias } from "./address-alias.js";
import * as hb from "harfbuzzjs";
import { isIP } from "./platform.js";
import { prepareSession } from "./session.js";
import { Spoofer } from "./spoof.js";

function key(text) {
  if (typeof text !== "string") throw new TypeError("Expected a string");
  return text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/ـ|[^\p{L}\p{N}]/gu, "");
}

function classify(item, text, places, iban) {
  if (places.has(key(item.text))) return "LOCATION";
  if (item.type === "PERSON") return "PERSON";
  const value = item.text
    .replace(/[\u200e\u200f\u061c]/gu, "")
    .replace(/[٠-٩۰-۹]/gu, (ch) => String(ch.charCodeAt(0) & 15));
  if (/^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/u.test(value)) return "EMAIL";
  const ip = isIP(value);
  if (
    ip === 4 ||
    (ip === 6 && text[item.start - 1] !== ":" && text[item.end] !== ":")
  )
    return "IP";
  const compact = value.replace(/[ \t-]/g, "").toUpperCase();
  if (
    compact.length === iban[compact.slice(0, 2)] &&
    /^[A-Z]{2}[0-9]{2}[A-Z0-9]+$/.test(compact)
  )
    return "IBAN";
  if (/^(?:\d{4}[-/]\d{2}[-/]\d{2}|\d{2}[-/]\d{2}[-/]\d{4})$/.test(value))
    return "DATE";
  if (!/^[+0-9() .\t-]+$/.test(value)) return "PII";
  const digits = value.replace(/[^0-9]/g, "");
  const prefix = text.slice(Math.max(0, item.start - 64), item.start);
  if (
    digits.length >= 8 &&
    digits.length <= 24 &&
    /(?:\baccount(?: number| no\.?)?|\bacct|الحساب|حساب)\s*[:#=-]?\s*$/i.test(
      prefix,
    )
  )
    return "ACCOUNT";
  if (
    /^(?:0|(?:00966|966)0?)[15]\d{8}$/.test(digits) ||
    (/^(?:\+|00)/.test(value) && digits.length >= 8 && digits.length <= 15) ||
    (digits.length === 10 &&
      /^\(?[2-9]\d{2}\)?[ .-]?[2-9]\d{2}[ .-]\d{4}$/.test(value)) ||
    (digits.length >= 7 &&
      digits.length <= 15 &&
      /(?:\bphone|\btel|\bmobile|جوال|هاتف)\s*:?\s*$/i.test(prefix))
  )
    return "PHONE";
  if (digits.length === 10 && /^[12]/.test(digits))
    return digits[0] === "1" ? "NATIONALID" : "IQAMA";
  if (digits.length === 16) return "CARD";
  return "PII";
}

export class Engine {
  #contextual;
  refine(text, hits) {
    return this.#contextual ? contextualSpans(text, hits) : hits;
  }
  #places;
  #iban;
  #spoofer;
  #person;

  #font;
  #covered;
  #typed;

  static fromBytes(
    bytes,
    meta,
    {
      companyNames = [],
      companyDict = {},
      spoofConfig = {},
      contextual = false,
    } = {},
  ) {
    const { ids, person } = meta;
    const blob = new hb.Blob(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    );
    if (typeof contextual !== "boolean")
      throw TypeError("Expected contextual boolean");
    const instance = new this(
      new hb.Font(new hb.Face(blob)),
      new Set(ids),
      new Set(person),
      new Spoofer(
        meta,
        companyNames,
        companyDict,
        spoofConfig,
        contextual ? addressAlias : undefined,
      ),
      meta,
    );
    instance.#contextual = contextual;
    return instance;
  }

  constructor(font, covered, person, spoofer, meta) {
    if (!font || !covered) throw new Error("Use await Hami.load()");
    this.#typed = meta.typed;
    this.#person = person;
    this.#spoofer = spoofer;
    this.#places = new Set(meta.places.map(key));
    this.#iban = meta.iban;

    this.#font = font;
    this.#covered = covered;
  }

  #run(text, start, end, spans) {
    const buffer = new hb.Buffer();
    buffer.addText(text.slice(start, end));
    buffer.guessSegmentProperties();
    hb.shape(this.#font, buffer);
    const clusters = new Map();
    const names = new Map();
    for (const { cluster, codepoint } of buffer.getGlyphInfos()) {
      if (this.#typed) {
        if (this.#typed[codepoint]) names.set(cluster, this.#typed[codepoint]);
      } else
        names.set(
          cluster,
          (names.get(cluster) ?? true) && this.#person.has(codepoint),
        );
      clusters.set(
        cluster,
        (clusters.get(cluster) ?? true) && this.#covered.has(codepoint),
      );
    }
    const starts = Array.from(clusters.keys()).sort((a, b) => a - b);
    for (const [i, a] of starts.entries()) {
      if (!clusters.get(a)) continue;
      const b = starts[i + 1] === undefined ? end : start + starts[i + 1];
      if (this.#typed) {
        const type = names.get(a);
        const last = spans.at(-1);
        if (!type && last?.end === start + a) last.end = b;
        else spans.push({ start: start + a, end: b, type: type ?? "PII" });
        continue;
      }
      const type = names.get(a) ? "PERSON" : "PII";
      const last = spans.at(-1);
      if (
        last &&
        (last.end === start + a ||
          (last.type === "PERSON" &&
            type === "PERSON" &&
            /^[ \t]+$/.test(text.slice(last.end, start + a))))
      ) {
        last.end = b;
        if (type !== "PERSON") last.type = "PII";
      } else spans.push({ start: start + a, end: b, type });
    }
  }

  // Half-open intervals in native JavaScript UTF-16 string offsets.
  detect(text) {
    if (typeof text !== "string") throw new TypeError("Expected a string");
    const spans = [];
    for (const line of text.matchAll(/[^\r\n]+/gu)) {
      let start = line.index;
      let previous;
      for (const m of line[0].matchAll(
        /[A-Za-z\u0620-\u064a\u066e-\u066f\u0671-\u06d3]/gu,
      )) {
        const arabic = m[0].codePointAt(0) >= 0x600;
        if (previous !== undefined && previous !== arabic) {
          this.#run(text, start, line.index + m.index, spans);
          start = line.index + m.index;
        }
        previous = arabic;
      }
      this.#run(text, start, line.index + line[0].length, spans);
    }
    return this.refine(
      text,
      spans.map((s) => {
        const item = { ...s, text: text.slice(s.start, s.end) };
        if (!this.#typed)
          item.type = classify(item, text, this.#places, this.#iban);
        return item;
      }),
    );
  }

  #replace(text, render, trim = false) {
    const parts = [];
    let pos = 0;
    for (const item of this.detect(text)) {
      let { start, end } = item;
      if (trim) {
        while (start > pos && /[ \t]/.test(text[start - 1])) start--;
        let right = end;
        while (right < text.length && /[ \t]/.test(text[right])) right++;
        if (
          start === 0 ||
          /[\r\n]/.test(text[start - 1]) ||
          right === text.length ||
          /[\r\n,.!?،؛؟:;]/.test(text[right])
        ) {
          end = right;
        } else if (start < item.start && right > end) {
          end = right;
          start++;
        } else start = item.start;
      }
      parts.push(text.slice(pos, start), render(item));
      pos = end;
    }
    return parts.join("") + text.slice(pos);
  }

  redact(text, replacement = "[-----]") {
    if (typeof replacement !== "string")
      throw new TypeError("Expected a string replacement");
    return this.#replace(text, () => replacement);
  }

  remove(text) {
    return this.#replace(text, () => "", true);
  }

  mask(text) {
    return this.#replace(text, (item) => "[" + item.type + "]");
  }

  spoof(text) {
    return this.#spoofer.replace(text, this.detect(text));
  }

  prepare(text, mode = "mask") {
    return prepareSession(text, this.detect(text), mode, this.#spoofer);
  }

  resetSpoof() {
    this.#spoofer.reset();
  }
}
