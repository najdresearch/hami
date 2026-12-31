import spec from "./pack-spec.js";
const jdbc = new RegExp(spec.jdbc, "i");
const classifier = spec.classification;
const exact = (source, flags = "i") =>
  new RegExp("^(?:" + source + ")(?![\\s\\S])", flags);
const identifier = exact(classifier.identifier, "");
const idLabel = new RegExp(classifier.idContext, "i");
const reference = exact(classifier.nonliteral.join("|"));
const expression = new RegExp(classifier.expression, "i");
const fallback = new RegExp("^(?:" + classifier.fallback + ")", "id");
const shell = exact(classifier.shell, "");
function nonliteral(text, a, b, assigned) {
  const value = text.slice(a, b);
  if (identifier.test(value))
    return idLabel.test(text.slice(Math.max(0, a - 96), a));
  if (!assigned) return reference.test(value);
  if (reference.test(value.trim().replace(/^`+|`+$/g, "")) || shell.test(value))
    return true;
  if (["=", "==", ">"].includes(value) && text[a - 1] === "=") return true;
  if (a && /['"«]/.test(text[a - 1])) return false;
  return expression.test(text.slice(a, a + 512));
}
const priority = ["mask", "censor", "remove", "block"];
function expandLabels(pattern) {
  for (const key of [
    "secretLabels",
    "codeLabels",
    "cue",
    "cvvCue",
    "digitWord",
    "passwordCue",
  ]) {
    if (!pattern.includes("{" + key + "}")) continue;
    let labels = spec[key].join("|").replace(/[ء-غف-ي]/gu, "$&[ـً-ٰٟ]*");
    if (!["secretLabels", "codeLabels"].includes(key))
      labels = labels.replaceAll(" ", "[ \\t]+");
    pattern = pattern.replaceAll("{" + key + "}", "(?:" + labels + ")");
  }
  return pattern;
}
const patterns = [
  ...spec.patterns.map((p) => new RegExp(p, "gd")),
  ...spec.credentials.map((p) => new RegExp(expandLabels(p), "gid")),
];
const word = (c) => !!c && /[\p{L}\p{N}\p{M}_]/u.test(c);
function normalize(text, loose) {
  const chars = [],
    indices = [];
  let pos = 0;
  for (const raw of text) {
    const at = pos;
    pos += raw.length;
    if (/[ـ\p{Cf}\u064b-\u065f\u0670]/u.test(raw)) continue;
    for (let c of raw.normalize("NFKC").toLowerCase()) {
      if (/\s/u.test(c)) c = " ";
      if (loose && "أإآٱ".includes(c)) c = "ا";
      if (chars.at(-1) === c && (c === " " || (loose && /\p{L}/u.test(c))))
        continue;
      chars.push(c);
      indices.push(at);
    }
  }
  indices.push(text.length);
  return [chars, indices];
}
const db = spec.database;
const review = new RegExp(db.review, "i");
const uriPattern = new RegExp(db.uri, "gi");
const userinfo = new RegExp(db.userinfo);
const param = new RegExp(db.query, "gi");
const fields = new RegExp(db.field, "gi");
const template = exact(db.template, "");
function literal(value) {
  if (template.test(value) || value === "TODO") return false;
  if (value.length > 1 && /["'{]/.test(value[0])) value = value.slice(1, -1);
  return !!value && !nonliteral(value, 0, value.length, true);
}
function* connections(text) {
  for (const m of text.matchAll(uriPattern)) {
    if (word(text[m.index - 1])) continue;
    let raw = m[0].replace(
      m[1].toLowerCase() === "jdbc:sqlserver" ? /[.,)]+$/ : /[.,;)]+$/,
      "",
    );
    if (raw.endsWith("]") && raw.split("]").length > raw.split("[").length)
      raw = raw.slice(0, -1);
    const tail = raw.slice(m[1].length + 3);
    const auth = userinfo.exec(tail);
    if (
      (auth && literal(auth[1])) ||
      Array.from(tail.matchAll(param)).some((v) => literal(v[1]))
    )
      yield [m.index, m.index + raw.length];
  }
  const field = new RegExp(db.field, "iy"),
    delimiter = new RegExp(db.delim, "y");
  let end = 0;
  for (const first of text.matchAll(fields)) {
    const start = first.index;
    if (start < end || word(text[start - 1])) continue;
    const keys = new Set();
    let secret = false,
      m = first;
    while (m) {
      const key = m[1].toLowerCase();
      keys.add(key);
      if (db.password.includes(key) && literal(m[2])) secret = true;
      end = m.index + m[0].length;
      delimiter.lastIndex = end;
      if (!delimiter.test(text)) break;
      field.lastIndex = delimiter.lastIndex;
      m = field.exec(text);
    }
    if (
      secret &&
      db.host.some((k) => keys.has(k)) &&
      (text.slice(start, end).includes(";") ||
        db.connectionKeys.some((k) => keys.has(k)))
    ) {
      if (text[end] === ";") end++;
      yield [start, end];
    }
  }
}
function dbAlias(value, n) {
  const uri = new RegExp(db.uri, "i").exec(value);
  const host = "db" + n + ".invalid";
  if (uri && uri.index === 0) {
    const scheme = uri[1].toLowerCase();
    if (scheme === "jdbc:sqlserver")
      return (
        scheme +
        "://" +
        host +
        ";databaseName=sample;user=demo;password=REDACTED;"
      );
    if (scheme.startsWith("jdbc:"))
      return scheme + "://" + host + "/sample?user=demo&password=REDACTED";
    return (
      scheme +
      "://demo:REDACTED@" +
      host +
      (["redis", "rediss"].includes(scheme) ? "/0" : "/sample")
    );
  }
  return value.includes(";")
    ? "Server=" + host + ";Database=sample;User Id=demo;Password=REDACTED;"
    : "host=" + host + " dbname=sample user=demo password=REDACTED";
}

function* secretRanges(text) {
  const defaults = new Map();
  for (const pattern of patterns)
    for (const m of text.matchAll(pattern)) {
      if (word(text[m.index - 1]) && !m[0].startsWith("-----")) continue;
      let [a, b] = m.indices.at(-1);
      if (m.length > 1) {
        if (['""', "''", "«»"].includes(text[a] + text[b - 1])) {
          a++;
          b--;
        }
      } else if (word(text[b]) && !m[0].startsWith("-----")) continue;
      if (m.length > 1) {
        if (
          text.slice(a, b).includes("&") &&
          /[?&][^\s?&=]+=$/.test(text.slice(Math.max(0, a - 256), a))
        ) {
          const tail = text.slice(a, b).search(/&[a-zA-Z_][a-zA-Z0-9_.%-]*=/);
          if (tail >= 0) {
            const offset = Math.max(0, a - 2048);
            const idx = text
              .slice(offset, a)
              .toLowerCase()
              .lastIndexOf("jdbc:");
            const at = offset + idx;
            const url = idx >= 0 && jdbc.exec(text.slice(at, b));
            if (url && at + url.index + url[0].length === b) a = at + url.index;
            else b = a + tail;
          }
        }
      }
      if (nonliteral(text, a, b, m.length > 1)) continue;
      if (["$", "os.getenv(", "os.environ.get("].includes(text.slice(a, b))) {
        const part = fallback.exec(text.slice(a, a + 512));
        if (part) {
          const [start, end] = part.indices[1] ?? part.indices[2];
          defaults.set([a + start, a + end].join(","), [a, b]);
          continue;
        }
      }
      defaults.delete([a, b].join(","));
      yield [a, b];
    }
  for (const [a, b] of defaults.values()) yield [a, b];
}
const mixed = spec.mixed;
const envRef = new RegExp(mixed.envRef, "gid");
const jsonStart = new RegExp(mixed.jsonStart);
const escapedKey = new RegExp(mixed.escapedKey, "i");
const scalar = new RegExp(mixed.scalar, "gid");
const unsupported = new RegExp(mixed.unsupported, "i");
const ignoreValue = new RegExp(mixed.ignoreValue, "i");
const continuation = new RegExp(mixed.continuation, "i");
const assignment = new RegExp(mixed.assignment, "i");
const mixedFields = mixed.fields.map((r) => new RegExp(r, "gid"));
const mixedIdentifiers = mixed.identifiers.map((r) => new RegExp(r, "gid"));
const mixedSafe = mixed.safe.map((r) => new RegExp(r, "gi"));
const mixedLabel = new RegExp(mixed.label, "i");
const mixedMasked = new RegExp(mixed.masked, "i");
const mixedRisk = new RegExp(mixed.risk, "i");
function mixedReview(text, hits) {
  if (unsupported.test(text) || escapedKey.test(text)) return true;
  let cursor = 0;
  for (const h of [...hits, null]) {
    if (h && h.type !== "SECRETS") continue;
    let gap = text.slice(cursor, h ? h.start : text.length);
    if (h) {
      if (h.kind !== "database") {
        if (
          assignment.test(gap) &&
          continuation.test(text.slice(h.end, h.end + 160))
        )
          return true;
        const label = mixedLabel.exec(gap.slice(-192));
        if (label) gap = gap.slice(0, gap.length - label[0].length);
      }
      cursor = h.end;
    }
    for (const safe of mixedSafe) gap = gap.replace(safe, " ");
    if (review.test(gap) || mixedRisk.test(gap)) return true;
  }
  return false;
}
export class Packs {
  #mixed;
  #database;
  #actions;
  #secrets;
  #tries = new Map();
  constructor(options = {}) {
    const {
      custom,
      confidential,
      secrets = false,
      profanity = false,
      actions = {},
    } = options;
    if (
      Object.keys(options).some(
        (k) =>
          ![
            "custom",
            "confidential",
            "secrets",
            "profanity",
            "actions",
          ].includes(k),
      )
    )
      throw Error("Unknown pack");
    if (
      typeof secrets !== "boolean" ||
      typeof profanity !== "boolean" ||
      !actions ||
      typeof actions !== "object" ||
      Array.isArray(actions)
    )
      throw TypeError("Invalid pack options");
    this.#actions = { ...spec.defaults, ...actions };
    this.#database = Object.hasOwn(actions, "database")
      ? actions.database
      : this.#actions.secrets;
    this.#mixed = this.#database === "spoof_mixed";
    if (this.#mixed) {
      if (Object.hasOwn(actions, "secrets"))
        throw Error(
          "Choose either mixed spoofing or a separate secrets action",
        );
      this.#database = "spoof";
    }
    if (![...priority, "spoof"].includes(this.#database))
      throw Error("Invalid database action");
    delete this.#actions.database;
    for (const [k, v] of Object.entries(this.#actions))
      if (!Object.hasOwn(spec.defaults, k) || !priority.includes(v))
        throw Error("Invalid pack action");
    this.#secrets = secrets;
    for (const [pack, terms] of Object.entries({
      custom,
      confidential,
      profanity: profanity ? spec.words : undefined,
    })) {
      if (terms === undefined) continue;
      if (!Array.isArray(terms) || !terms.length)
        throw Error("Expected nonempty term list");
      const loose = pack === "profanity";
      if (!this.#tries.has(loose)) this.#tries.set(loose, new Map());
      for (const term of terms) {
        if (typeof term !== "string") throw TypeError("Expected a string");
        const key = Array.from(normalize(term, loose)[0].join("").trim());
        if (!key.length || key.length > 256)
          throw Error("Expected 1–256 normalized characters");
        let node = this.#tries.get(loose);
        for (const c of key) {
          if (!node.has(c)) node.set(c, new Map());
          node = node.get(c);
        }
        if (!node.has("")) node.set("", new Set());
        node.get("").add(pack);
      }
    }
  }
  detect(text) {
    if (typeof text !== "string") throw TypeError("Expected text");
    const hits = [];
    const add = (pack, start, end) =>
      hits.push({
        type: pack.toUpperCase(),
        start,
        end,
        action: this.#actions[pack],
      });
    if (this.#secrets)
      for (const [start, end] of connections(text)) {
        hits.push({
          type: "SECRETS",
          start,
          end,
          action: this.#database,
          kind: "database",
        });
      }
    const mixedLog = this.#mixed && hits.some((h) => h.kind === "database");
    const refs = new Map();
    if (mixedLog)
      for (const m of text.matchAll(envRef)) refs.set(...m.indices[1]);
    if (this.#secrets)
      for (const [a, b] of secretRanges(text))
        if (refs.get(a) !== b) add("secrets", a, b);
    if (mixedLog) {
      // Match the original scalar to preserve source offsets and duplicate keys.
      for (const m of text.matchAll(scalar)) {
        const [a, b] = m.indices[1] ?? m.indices[2] ?? m.indices[3];
        const value = text.slice(a, b);
        if (!ignoreValue.test(value) && !mixedMasked.test(value) &&
            !nonliteral(text, a, b, true)) add("secrets", a, b);
      }
      for (const pattern of mixedFields)
        for (const m of text.matchAll(pattern)) {
          const [a, b] = m.indices[1];
          if (!mixedMasked.test(m[1]) && !nonliteral(text, a, b, true))
            add("secrets", a, b);
        }
      for (const h of hits) h.action = "spoof";
    }
    for (const [loose, root] of this.#tries) {
      const [s, idx] = normalize(text, loose);
      for (let i = 0; i < s.length; i++) {
        if (!root.has(s[i]) || (word(s[i]) && word(s[i - 1]))) continue;
        let node = root;
        for (let j = i; j < s.length; j++) {
          node = node.get(s[j]);
          if (!node) break;
          if (node.has("") && (!word(s[j]) || !word(s[j + 1])))
            for (const pack of node.get("")) add(pack, idx[i], idx[j + 1]);
        }
      }
    }
    const ends = new Map();
    return hits.sort(order).filter(({ type, end }) => {
      if (end <= (ends.get(type) ?? -1)) return false;
      ends.set(type, end);
      return true;
    });
  }
  protect(text, { pii } = {}) {
    const entities = this.detect(text);
    const isMixed = this.#mixed && entities.some((h) => h.kind === "database");
    if (pii) {
      if (isMixed)
        for (const pattern of mixedIdentifiers)
          for (const m of text.matchAll(pattern)) {
            const [start, end] = m.indices[1];
            entities.push({ type: "LOG_ID", start, end, action: "mask" });
          }
      for (const { type, start, end } of pii.detect(text))
        entities.push({ type, start, end, action: "mask" });
      entities.sort(order);
    }
    if (isMixed && mixedReview(text, entities))
      return {
        text: null,
        blocked: true,
        entities,
        reason: "credential_context",
      };
    const spans = [];
    for (const h of entities) {
      if (h.action === "block") return { text: null, blocked: true, entities };
      const prev = spans.at(-1);
      if (!prev || prev.end <= h.start) {
        spans.push({ ...h });
        continue;
      }
      if (prev.action === "spoof" && h.end <= prev.end) continue;
      if (prev.action === "spoof" || h.action === "spoof") {
        prev.action = "mask";
        prev.type = "SECRETS";
        prev.end = Math.max(prev.end, h.end);
        continue;
      }
      prev.end = Math.max(prev.end, h.end);
      if (priority.indexOf(h.action) > priority.indexOf(prev.action)) {
        prev.action = h.action;
        prev.type = h.type;
      }
    }
    let cursor = 0,
      out = "",
      serial = 0;
    if (!isMixed && entities.some((hit) => hit.action === "spoof")) {
      let start = 0;
      for (const span of spans) {
        if (review.test(text.slice(start, span.start)))
          return {
            text: null,
            blocked: true,
            entities,
            reason: "credential_context",
          };
        start = span.end;
      }
      if (review.test(text.slice(start)))
        return {
          text: null,
          blocked: true,
          entities,
          reason: "credential_context",
        };
    }
    const jsonLog = isMixed && jsonStart.test(text);
    const aliases = new Map();
    for (const h of spans) {
      let replacement;
      if (h.action === "spoof") {
        const value = text.slice(h.start, h.end);
        if (!aliases.has(value)) {
          let alias;
          do {
            alias =
              h.kind === "database"
                ? dbAlias(value, ++serial)
                : "HAMI_SECRET_" + ++serial;
          } while (text.includes(alias));
          aliases.set(value, alias);
        }
        replacement = aliases.get(value);
      } else
        replacement = { mask: "[" + h.type + "]", remove: "", censor: "***" }[
          h.action
        ];
      if (jsonLog && /^[0-9]+$/.test(text.slice(h.start, h.end)) &&
          text.slice(cursor, h.start).trimEnd().endsWith(":"))
        replacement = JSON.stringify(replacement);
      out += text.slice(cursor, h.start) + replacement;
      cursor = h.end;
    }
    out += text.slice(cursor);
    if (jsonLog) {
      try {
        JSON.parse(text);
        JSON.parse(out);
      } catch {
        return { text: null, blocked: true, entities, reason: "invalid_json" };
      }
    }
    if (isMixed)
      for (const h of entities) {
        if (h.type !== "SECRETS") continue;
        const value = text.slice(h.start, h.end);
        if (out.includes(value))
          return {
            text: null,
            blocked: true,
            entities,
            reason: "repeated_secret",
          };
        if (h.kind === "database")
          for (const [a, b] of secretRanges(value)) {
            const part = value.slice(a, b);
            if (Array.from(part).length >= 4 && out.includes(part))
              return {
                text: null,
                blocked: true,
                entities,
                reason: "repeated_secret",
              };
          }
      }
    return { text: out, blocked: false, entities };
  }
}
function order(a, b) {
  return (
    a.start - b.start ||
    b.end - a.end ||
    (a.type < b.type ? -1 : a.type > b.type ? 1 : 0)
  );
}
