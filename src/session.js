import { randomBytes, hex } from "./platform.js";
import { types } from "./spoof.js";

const token = /⟦[A-Z_0-9]+:[a-f0-9]{32}⟧/gu;
const ambiguous = "Ambiguous spoofed text. Use mask mode for this request.";
const left = /[\p{L}\p{N}\p{M}_@][.+-]?$/u;
const right = /^[.+-]?[\p{L}\p{N}\p{M}_@]/u;

class Request {
  #text;
  #entries = new Map();
  #pattern;
  #prefixes = new Set();
  #masked;
  constructor(parts, spans, masked) {
    this.#masked = masked;
    this.#text = parts.join("");
    const expected = [];
    let pos = 0;
    for (const [i, item] of spans.entries()) {
      pos += parts[2 * i].length;
      const alias = parts[2 * i + 1];
      const old = this.#entries.get(alias);
      if (old && (old.type !== item.type || old.text !== item.text))
        throw new Error(ambiguous);
      this.#entries.set(alias, item);
      const prefix = this.#text[pos - 1];
      if (
        !masked &&
        item.type === "PERSON" &&
        /[بلو]/u.test(prefix) &&
        !left.test(this.#text.slice(Math.max(0, pos - 4), pos - 1))
      )
        this.#prefixes.add(prefix + alias);
      expected.push([pos, alias]);
      pos += alias.length;
    }
    if (masked) this.#pattern = token;
    else if (this.#entries.size) {
      const keys = [...this.#entries.keys()].sort(
        (a, b) => b.length - a.length,
      );
      this.#pattern = new RegExp(
        keys.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
        "gu",
      );
      let i = 0;
      for (const match of this.#matches(this.text)) {
        if (match.index !== expected[i]?.[0] || match[0] !== expected[i]?.[1])
          throw new Error(ambiguous);
        i++;
      }
      if (i !== expected.length) throw new Error(ambiguous);
    }
  }

  get text() {
    return this.#text;
  }

  *#matches(text) {
    if (!this.#pattern) return;
    for (const m of text.matchAll(this.#pattern)) {
      const end = m.index + m[0].length;
      if (this.#masked) {
        yield m;
        continue;
      }
      if (right.test(text.slice(end, end + 3))) continue;
      const start = m.index;
      if (
        !left.test(text.slice(Math.max(0, start - 3), start)) ||
        (this.#prefixes.has(text[start - 1] + m[0]) &&
          !left.test(text.slice(Math.max(0, start - 4), start - 1)))
      )
        yield m;
    }
  }

  // UTF-16 offsets for styling the same aliases restore() recognizes.
  // Do not expose the original values or the request mapping.
  aliasRanges(text) {
    if (!this.#entries) throw new Error("Request closed");
    if (typeof text !== "string") throw new TypeError("Expected a string");
    return Array.from(this.#matches(text), (match) => ({
      start: match.index,
      end: match.index + match[0].length,
    }));
  }

  restore(response, allow = null) {
    return this.#restore(response, allow, null);
  }

  restoreWithRanges(response, allow = null) {
    const ranges = [];
    const text = this.#restore(response, allow, ranges);
    return { text, ranges };
  }

  #restore(response, allow, ranges) {
    if (!this.#entries) throw new Error("Request closed");
    if (typeof response !== "string")
      throw new TypeError("Expected a response string");
    if (
      allow !== null &&
      (typeof allow === "string" || !allow[Symbol.iterator])
    )
      throw new TypeError("Expected a collection of types");
    const allowed = allow === null ? types : new Set(allow);
    for (const label of allowed)
      if (!types.has(label)) throw new Error("Unknown entity type");
    if (this.#masked && /[⟦⟧]/u.test(response.replace(token, "")))
      throw new Error("Malformed mask reference");
    let pos = 0;
    let shift = 0;
    const parts = [];
    for (const m of this.#matches(response)) {
      const entry = this.#entries.get(m[0]);
      if (!entry) throw new Error("Unknown mask reference");
      const value = allowed.has(entry.type) ? entry.text : m[0];
      if (ranges && value !== m[0]) {
        const start = m.index + shift;
        ranges.push({ start, end: start + value.length });
        shift += value.length - m[0].length;
      }
      parts.push(response.slice(pos, m.index), value);
      pos = m.index + m[0].length;
    }
    return parts.join("") + response.slice(pos);
  }

  close() {
    this.#prefixes.clear();
    this.#entries = null;
    this.#pattern = null;
    this.#text = "";
  }

  toJSON() {
    throw new Error("Local request mappings cannot be serialized");
  }
}

export function prepareSession(text, spans, mode, spoofer) {
  if (mode === "spoof")
    return spoofer.replace(
      text,
      spans,
      (parts, items) => new Request(parts, items, false),
    );
  if (mode !== "mask") throw new Error("Expected mask or spoof");
  if (/[⟦⟧]/u.test(text)) throw new Error("Reserved mask delimiter");
  const parts = [];
  const tokens = new Map();
  let pos = 0;
  for (const item of spans) {
    const id = item.type + ":" + item.text;
    if (!tokens.has(id))
      tokens.set(id, "⟦" + item.type + ":" + hex(randomBytes(16)) + "⟧");
    parts.push(text.slice(pos, item.start), tokens.get(id));
    pos = item.end;
  }
  parts.push(text.slice(pos));
  return new Request(parts, spans, true);
}
