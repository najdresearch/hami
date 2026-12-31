import { readFileSync } from "node:fs";
let model;
function load() {
  if (!model) {
    const m = JSON.parse(
      readFileSync(new URL("./gate-model.json", import.meta.url), "utf8"),
    );
    m.embedding = new Int8Array(Buffer.from(m.embedding, "base64"));
    model = m;
  }
  return model;
}
function shape(w) {
  if (!w) return "_";
  if (/[0-9٠-٩۰-۹]/.test(w[0])) return "d";
  if (w[0] >= "ء") return "a";
  if (/^[A-Z]+$/.test(w)) return "U";
  if (/^[A-Z]/.test(w)) return /[A-Z]/.test(w.slice(1)) ? "M" : "T";
  return "l";
}
function bucket(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 16383;
  return h;
}
export function neuralCandidates(text) {
  if (typeof text !== "string") throw new Error("Expected text");
  const { classes, embedding, head, bias } = load();
  const words = Array.from(text.matchAll(/[a-zA-Z]+|[ء-ي]+|[0-9٠-٩۰-۹]+/gu));
  const raw = ["", "", ...words.map((m) => m[0]), "", ""];
  const shapes = raw.map(shape),
    low = raw.map((w, i) => (shapes[i] === "d" ? "#" : w.toLowerCase()));
  const found = [];
  for (let i = 2; i < words.length + 2; i++) {
    const m = words[i - 2],
      start = m.index;
    const [p, q, w, x, y] = low.slice(i - 2, i + 3);
    if (w === "#" || w.length > 48) continue;
    const [a, b, c, d, e] = shapes.slice(i - 2, i + 3);
    const vals = [
      w,
      p,
      q,
      x,
      y,
      w.slice(0, 3),
      w.slice(-3),
      w.slice(-2),
      q + " " + w,
      w + " " + x,
      q + " " + x,
      c,
      b + c + d,
      a + b + c,
      c + d + e,
      q + c,
      c + x,
      String(Math.min(12, w.length)),
      text.slice(Math.max(0, start - 5), start).includes(":") ? ":" : ".",
    ];
    const z = new Int32Array(16);
    for (let j = 0; j < vals.length; j++) {
      const ix = bucket(String.fromCharCode(65 + j) + vals[j]) * 16;
      for (let k = 0; k < 16; k++) z[k] += embedding[ix + k];
    }
    const logits = head.map((row, j) =>
      row.reduce((sum, v, k) => sum + v * Math.max(0, z[k]), bias[j]),
    );
    const best = Math.max(...logits),
      top = logits.indexOf(best);
    if (top)
      found.push([
        start,
        start + m[0].length,
        classes[top],
        best - Math.max(...logits.filter((_, j) => j !== top)),
      ]);
  }
  return found;
}
function accept(text, a, b, k, x) {
  const word = text.slice(a, b);
  const cue =
    /(?:occupation|job title|employer|name|company|resides at|address)[:* ]{1,6}$/i.test(
      text.slice(Math.max(0, a - 28), a),
    );
  if (k === "PERSON") return x >= 38000;
  if (k === "ORG")
    return x >= (cue ? 16000 : /[a-z][A-Z]/.test(word) ? 30000 : 49000);
  if (k === "OCCUPATION")
    return x >= (cue ? 16000 : /^[a-z]+$/.test(word) ? 31000 : 33000);
  if (k === "ADDRESS") {
    const number = /[0-9٠-٩۰-۹] +(?:[A-Za-z]+ ){0,3}$/.test(
      text.slice(Math.max(0, a - 56), a),
    );
    return (
      x >= (number && word.length >= 3 ? 14000 : word[0] >= "ء" ? 32000 : 59000)
    );
  }
  return false;
}
export function neuralHits(text) {
  const findings = neuralCandidates(text),
    hits = [];
  findings.forEach(([a, b, k, x], i) => {
    const prev = findings[i - 1],
      next = findings[i + 1];
    let adjacent = 0;
    if (prev?.[2] === k && text.slice(prev[1], a) === " ") adjacent = prev[3];
    if (next?.[2] === k && text.slice(b, next[0]) === " ")
      adjacent = Math.max(adjacent, next[3]);
    const field =
      /(?:^|[ \n])(?:full name|employee name|patient name|اسم المستفيد|اسم المراجع|اسم الموظف|الاسم الكامل|occupation|job title|المهنة|employer|جهة العمل|اسم المنشأة|company name) *: +(?:[A-Za-zء-ي]+ ){0,2}$/i.test(
        text.slice(Math.max(0, a - 64), a),
      );
    if (
      (field && Math.min(x, adjacent) >= 5000 && x + adjacent >= 21000) ||
      accept(text, a, b, k, x) ||
      (Math.min(x, adjacent) >= 12000 && x + adjacent >= 56000)
    ) {
      if (k === "ORG" && field) {
        const tail =
          /^ (?:Consulting|Technologies|Industries|Solutions|Group|Services|Holdings|Inc|LLC)(?![a-zA-Z])/.exec(
            text.slice(b),
          );
        if (tail) b += tail[0].length;
      }
      const prevHit = hits.at(-1);
      if (prevHit?.[2] === k && text.slice(prevHit[1], a) === " ")
        prevHit[1] = b;
      else hits.push([a, b, k]);
    }
  });
  return hits;
}
