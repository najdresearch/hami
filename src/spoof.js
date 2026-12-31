import { isIP, mac, firstWord, hex, randomBytes } from "./platform.js";
export const types = new Set([
  "ACCOUNT",
  "ADDRESS",
  "AGE",
  "API_KEY",
  "BLOOD_TYPE",
  "BUILDING",
  "CARD",
  "COOKIE",
  "CVV",
  "DATE",
  "DB_CONNECTION",
  "DEVICE_ID",
  "EDUCATION",
  "EMAIL",
  "EMPLOYEE_ID",
  "EMPLOYMENT",
  "ETHNICITY",
  "GENDER",
  "IBAN",
  "ID",
  "IP",
  "IQAMA",
  "LANGUAGE",
  "LOCATION",
  "MEDICAL_RECORD",
  "NATIONALID",
  "OCCUPATION",
  "ORG",
  "ORIENTATION",
  "OTP",
  "PASSWORD",
  "PERSON",
  "PHONE",
  "PII",
  "PIN",
  "PLATE",
  "POLICY",
  "POLITICAL_VIEW",
  "POSTCODE",
  "RECORD",
  "REGISTRATION",
  "RELIGION",
  "SECRET",
  "SPOKEN_ID",
  "SWIFT",
  "TIME",
  "TITLE",
  "TOKEN",
  "USERNAME",
]);
const formatted = new Set([
  "IBAN",
  "DATE",
  "PHONE",
  "CARD",
  "ACCOUNT",
  "NATIONALID",
  "IQAMA",
]);
const clean = (s) =>
  s
    .replace(/[\u200e\u200f\u061c]/gu, "")
    .replace(/[٠-٩۰-۹]/gu, (c) => String(c.charCodeAt(0) & 15));
function canonical(kind, raw) {
  const value = clean(raw).toLowerCase();
  if (kind === "PERSON" || kind === "LOCATION")
    return value.normalize("NFKD").replace(/ـ|[^\p{L}\p{N}]/gu, "");
  if (kind === "IP") {
    if (!isIP(value)) throw new Error("Invalid IP address");
    return isIP(value) === 6
      ? new URL("http://[" + value + "]/").hostname.slice(1, -1)
      : value;
  }
  if (kind === "EMAIL") return value.trim();
  if (!formatted.has(kind)) return value;
  if (kind === "IBAN") return value.replace(/[\s-]/g, "").toUpperCase();
  let digits = value.replace(/[^0-9]/g, "");
  if (kind === "DATE" && /^\d{2}[-/]/.test(value))
    return digits.slice(4) + digits.slice(2, 4) + digits.slice(0, 2);
  if (kind === "PHONE") {
    if (digits.startsWith("00")) digits = digits.slice(2);
    if (/^(?:9660?|0)[15]\d{8}$/.test(digits)) return "966" + digits.slice(-9);
    if (digits.length === 10 && !value.startsWith("+")) return "1" + digits;
  }
  return digits;
}

function layout(kind, raw, value) {
  if (!formatted.has(kind)) return value;
  const digits = clean(raw);
  if (kind === "DATE" && /^\d{2}[-/]/.test(digits))
    value = value.slice(6) + value.slice(4, 6) + value.slice(0, 4);
  if (kind === "PHONE") {
    const source = digits.replace(/\D/g, "");
    if (value.startsWith("966") && value.length === 12)
      value = source.slice(0, -9) + value.slice(-9);
    else if (source.startsWith("00")) value = "00" + value;
    else if (
      source.length === 10 &&
      value.length === 11 &&
      value.startsWith("1")
    )
      value = value.slice(1);
  }
  const mask = kind === "IBAN" ? /[a-zA-Z0-9٠-٩۰-۹]/gu : /[0-9٠-٩۰-۹]/gu;
  if ((raw.match(mask) ?? []).length !== value.length) return value;
  let i = 0;
  return raw.replace(mask, (orig) => {
    const c = value[i++];
    if (/[٠-٩۰-۹]/u.test(orig) && /\d/.test(c))
      return String.fromCharCode((orig.charCodeAt(0) & ~15) + Number(c));
    return c;
  });
}

function candidate(kind, source, d) {
  const n = firstWord(d);
  const nums = Array.from(d, (x) => x % 10).join("");
  switch (kind) {
    case "EMAIL":
      return (
        ["lina", "omar", "noura", "sami"][d[4] % 4] +
        "." +
        ["salem", "hamad", "rashid", "fahad"][d[5] % 4] +
        nums.slice(0, 5) +
        "@example.com"
      );
    case "IP":
      if (source.includes(":"))
        return "2001:db8::" + ((n % 65535) + 1).toString(16);
      return (
        ["192.0.2.", "198.51.100.", "203.0.113."][d[4] % 3] + ((n % 254) + 1)
      );
    case "DATE":
      return new Date(Date.UTC(2000, 0, 1 + (n % 9132)))
        .toISOString()
        .slice(0, 10)
        .replaceAll("-", "");
    case "IBAN":
      return source.slice(0, 2) + "00" + nums.slice(0, source.length - 4);
    case "PHONE": {
      if (/^966[15]\d{8}$/.test(source))
        return (
          source.slice(0, 4) +
          (source[3] === "1" ? "123467"[d[9] % 6] : nums[8]) +
          nums.slice(0, 7)
        );
      if (source.length === 11 && source.startsWith("1"))
        return (
          "1" +
          ["202", "212", "415", "617", "310"][d[4] % 5] +
          "55501" +
          nums.slice(0, 2)
        );
      const size = ["971", "962", "965", "968", "973", "974"].includes(
        source.slice(0, 3),
      )
        ? 3
        : 2;
      return source.slice(0, size) + nums.slice(0, source.length - size);
    }
    case "IQAMA":
    case "NATIONALID":
      return source[0] + nums.slice(0, 9);
    case "CARD": {
      const body = "4" + nums.slice(0, 14);
      const sum = Array.from(body, Number).reduce(
        (total, x, i) => total + (i % 2 ? x : x < 5 ? 2 * x : 2 * x - 9),
        0,
      );
      return body + ((101 - (sum % 10)) % 10);
    }
    case "ACCOUNT":
      return nums.slice(0, source.length);
    default:
      return "REF-" + hex(d).slice(0, 12).toUpperCase();
  }
}

function checkMap(obj, allowed) {
  if (
    !obj ||
    typeof obj !== "object" ||
    Array.isArray(obj) ||
    Object.keys(obj).some((k) => !allowed.has(k))
  )
    throw new Error("Invalid spoof settings");
}
function entries(values) {
  if (typeof values === "string") throw new TypeError("Expected a collection");
  const items = [...values];
  if (items.some((v) => typeof v !== "string" || !v.trim()))
    throw new Error("Invalid entry");
  return items;
}

export class Spoofer {
  constructor(meta, names, directory, config, addressCandidate) {
    this.addressCandidate = addressCandidate;
    checkMap(
      config,
      new Set([
        "seed",
        "preserve_format",
        "name_style",
        "pools",
        "equivalents",
      ]),
    );
    const {
      seed,
      preserve_format = true,
      name_style = "international",
      pools = {},
    } = config;
    if (seed !== undefined && (typeof seed !== "string" || !seed.length))
      throw new Error("Invalid seed");
    if (
      typeof preserve_format !== "boolean" ||
      !["international", "saudi"].includes(name_style)
    )
      throw new Error("Invalid spoof settings");
    this.seed = seed;
    this.preserve = preserve_format;
    const profile = name_style === "saudi" ? meta.saudi : meta.aliases;
    this.pools = {
      PERSON: profile.given.flatMap((g) =>
        profile.family.map((f) => g.map((v, i) => v + " " + f[i])),
      ),
      LOCATION: meta.saudi.locations,
    };
    this.links = { PERSON: new Map(), LOCATION: new Map() };
    const link = (kind, group) => {
      const values = entries(group).map((v) => canonical(kind, v));
      if (values.length < 2 || values.some((v) => !v))
        throw new Error("Invalid equivalent spellings");
      const table = this.links[kind];
      const roots = new Set(values.map((v) => table.get(v)).filter(Boolean));
      if (roots.size > 1) throw new Error("Conflicting equivalent spellings");
      const root = roots.values().next().value ?? values[0];
      for (const v of values) table.set(v, root);
    };
    for (const [kind, pairs] of Object.entries(this.pools))
      for (const pair of pairs) link(kind, pair);
    const groups = config.equivalents ?? {};
    checkMap(groups, new Set(["PERSON", "LOCATION"]));
    for (const [k, items] of Object.entries(groups)) {
      if (!Array.isArray(items)) throw new Error("Expected groups");
      for (const group of items) link(k, group);
    }
    checkMap(pools, types);
    checkMap(directory, types);
    for (const [k, values] of Object.entries(pools)) {
      this.pools[k] = entries(values).map((v) => [v]);
      if (!this.pools[k].length) throw new Error("Empty alias pool");
    }
    this.excluded = new Set(
      entries(names).map((v) => this.identity("PERSON", v)),
    );
    for (const [k, values] of Object.entries(directory))
      for (const v of entries(values)) this.excluded.add(this.identity(k, v));
    this.reset();
  }

  identity(kind, value) {
    const v = canonical(kind, value);
    return this.links[kind]?.get(v) ?? v;
  }

  tag(source) {
    return hex(mac(this.secret, "reserve|" + source));
  }

  reset() {
    this.secret = this.seed ?? randomBytes(32);
    this.mapping = new Map();
    this.reserved = new Set([...this.excluded].map((v) => this.tag(v)));
  }

  replace(text, spans, prepare) {
    const pending = new Map();
    const occupied = new Set(
      spans.map((s) => this.tag(this.identity(s.type, s.text))),
    );
    const parts = [];
    let pos = 0;
    for (const item of spans) {
      const { type: kind, text: raw } = item;
      const source = this.identity(kind, raw);
      const digest = mac(this.secret, kind + "|" + source);
      const id = hex(digest);
      let pair = this.mapping.get(id) ?? pending.get(id);
      const pool = this.pools[kind];
      if (!pair) {
        for (let attempt = 0; attempt < (pool?.length ?? 1024); attempt++) {
          const proposal = pool
            ? pool[(firstWord(digest) + attempt) % pool.length]
            : [
                kind === "ADDRESS" && this.addressCandidate
                  ? this.addressCandidate(raw, mac(digest, String(attempt)))
                  : candidate(kind, source, mac(digest, String(attempt))),
              ];
          const keys = proposal.map((v) => this.tag(this.identity(kind, v)));
          if (
            keys.every(
              (k) =>
                k !== this.tag("") && !this.reserved.has(k) && !occupied.has(k),
            )
          ) {
            keys.forEach((k) => occupied.add(k));
            pending.set(id, proposal);
            pair = proposal;
            break;
          }
        }
        if (!pair) throw new Error("No unused " + kind + " alias");
      }
      let value = pair[pair.length > 1 && /[\u0600-\u06ff]/u.test(raw) ? 1 : 0];
      if (this.preserve && !pool) value = layout(kind, raw, value);
      parts.push(text.slice(pos, item.start), value);
      pos = item.end;
    }
    parts.push(text.slice(pos));
    // Validate reversibility before committing any new aliases.
    const result = prepare ? prepare(parts, spans) : parts.join("");
    for (const [id, pair] of pending) this.mapping.set(id, pair);
    for (const k of occupied) this.reserved.add(k);
    return result;
  }
}
