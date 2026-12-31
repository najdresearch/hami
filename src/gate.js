import { neuralHits } from "./neural.js";
// Local only. A draft must be reviewed before any free-text export.
const intents = new Set(["reschedule", "request_status", "request_support"]);
const languages = new Set(["ar", "en"]);
export function restrictedPayload(intent, language) {
  if (
    arguments.length !== 2 ||
    !intents.has(intent) ||
    !languages.has(language)
  )
    throw new Error("Blocked by export policy");
  return new TextEncoder().encode(JSON.stringify({ intent, language }));
}
export function reviewMask(engine, text, inspect) {
  if (typeof text !== "string" || !text.trim() || typeof inspect !== "function")
    throw new Error("Blocked by export policy");
  function checked(value) {
    const spans = inspect(value);
    if (!Array.isArray(spans)) throw new Error("Invalid inspection result");
    for (const s of spans) {
      if (
        !Array.isArray(s) ||
        s.length !== 2 ||
        !Number.isSafeInteger(s[0]) ||
        !Number.isSafeInteger(s[1]) ||
        s[0] < 0 ||
        s[1] <= s[0] ||
        s[1] > value.length
      )
        throw new Error("Invalid inspection span");
    }
    return spans;
  }
  const covered = new Uint8Array(text.length);
  for (const h of engine.detect(text)) covered.fill(1, h.start, h.end);
  for (const [a, b] of checked(text))
    for (let i = a; i < b; i++)
      if (!covered[i] && !/\s/u.test(text[i]))
        throw new Error("Review required");
  const draft = engine.mask(text);
  if (checked(draft).length || engine.detect(draft).length)
    throw new Error("Review required");
  return draft;
}

import { readFileSync } from "node:fs";
const rules = [];
const context = new Map();
for (const [kind, source, mode = "fold"] of JSON.parse(
  readFileSync(new URL("./gate-rules.json", import.meta.url), "utf8"),
)) {
  if (mode === "context") {
    const [left, value, right] = source;
    if (!context.has(kind)) context.set(kind, []);
    context.get(kind).push([
      new RegExp("^(?:" + value + ")$", "u"),
      new RegExp("(?:" + left + ")$", "u"),
      new RegExp("^(?:" + right + ")", "u"),
    ]);
  } else rules.push([kind, new RegExp(source, "dgu"), mode]);
}

// Slice by UTF-16 first, then bound the context in Unicode code points.
function ambiguous(text, start, end, type) {
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) ||
      start < 0 || end <= start || end > text.length)
    throw new Error("Invalid detector span");
  const checks = context.get(type);
  if (!checks) return false;
  const candidate = text.slice(start, end);
  return checks.some(([value, left, right]) =>
    value.test(candidate) &&
    left.test([...text.slice(Math.max(0, start - 192), start)].slice(-96).join("")) &&
    right.test([...text.slice(end, end + 192)].slice(0, 96).join(""))
  );
}
const from = "ABCDEFGHIJKLMNOPQRSTUVWXYZ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹أإآٱ";
const to = "abcdefghijklmnopqrstuvwxyz01234567890123456789اااا";
function valid(value, mode) {
  if (mode === "fold" || mode === "case") return true;
  if (mode === "luhn") {
    if (new Set(value).size < 3) return false;
    let total = 0;
    for (let i = 0; i < value.length; i++) {
      const n = Number(value[value.length - 1 - i]) * (i % 2 ? 2 : 1);
      total += n > 9 ? n - 9 : n;
    }
    return total % 10 === 0;
  }
  if (mode === "phone") {
    const digits = value.split(/x|ext/, 1)[0].replace(/[^0-9]/g, "");
    return digits.length >= 7 && digits.length <= 15;
  }
  if (mode === "date") {
    const [d, m, y] = /^[0-9]+$/.test(value)
      ? [value.slice(6), value.slice(4, 6), value.slice(0, 4)]
      : value.split(/[\/.-]/);
    const date = new Date(Date.UTC(+y, +m - 1, +d));
    return (
      date.getUTCFullYear() === +y &&
      date.getUTCMonth() === +m - 1 &&
      date.getUTCDate() === +d
    );
  }
  throw new Error("Unknown Gate rule mode");
}
export function inspectFields(text) {
  if (typeof text !== "string") throw new Error("Expected text");
  let normalized = "",
    index = 0;
  const starts = [],
    ends = [],
    matches = [];
  for (const char of text) {
    for (const c of char.normalize("NFKC")) {
      if (
        /[\u061c\u0640\u064b-\u065f\u0670\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u.test(
          c,
        )
      )
        continue;
      const i = from.indexOf(c);
      normalized += i < 0 ? c : to[i];
      for (let j = 0; j < c.length; j++) {
        starts.push(index);
        ends.push(index + char.length);
      }
    }
    index += char.length;
  }
  for (const [kind, re, mode] of rules)
    for (const m of (mode === "case" ? text : normalized).matchAll(re)) {
      if (!valid(m[1], mode)) continue;
      const [a, b] = m.indices[1];
      const hit = mode === "case" ? [a, b, kind] : [starts[a], ends[b - 1], kind];
      if (!ambiguous(text, ...hit)) matches.push(hit);
    }
  return matches
    .sort(order)
    .filter((m, i, arr) => i === 0 || order(m, arr[i - 1]) !== 0);
}
function order(a, b) {
  return a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0);
}
export function gateDetect(engine, text) {
  const matches = inspectFields(text).concat(neuralHits(text));
  for (const { start, end, type } of engine.detect(text))
    if (!ambiguous(text, start, end, type)) matches.push([start, end, type]);
  const out = [];
  for (const [start, end, type] of matches.sort(order)) {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      end > text.length ||
      end <= start
    )
      throw new Error("Invalid detector span");
    const last = out.at(-1);
    if (last && start < last.end) {
      last.end = Math.max(last.end, end);
      if (type !== last.type) last.type = "PII";
    } else out.push({ start, end, type });
  }
  return out;
}
export function gateMask(engine, text) {
  if (typeof text !== "string" || !text.trim())
    throw new Error("Blocked by export policy");
  let cursor = 0,
    draft = "";
  for (const { start, end } of gateDetect(engine, text)) {
    draft += text.slice(cursor, start) + "[PII]";
    cursor = end;
  }
  draft += text.slice(cursor);
  if (gateDetect(engine, draft).length) throw new Error("Review required");
  return draft;
}
