import { Packs } from "../packs.js";

function probability(value) {
  if (!Number.isFinite(value) || value < 0 || value > 1)
    throw RangeError("Expected a finite score between 0 and 1");
  return value;
}

const dictionary = value => value && typeof value === "object" && !Array.isArray(value);

export const privacyDetector = Symbol("privacyDetector");

function checked(detector) {
  return text => {
    if (typeof text !== "string") throw TypeError("Expected text");
    const hits = detector(text);
    if (!Array.isArray(hits)) throw TypeError("Expected a list of spans");
    let last = 0;
    return Array.from(hits, hit => {
      const {start, end, type} = hit;
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < last ||
          end <= start || end > text.length || typeof type !== "string" ||
          !/^[A-Z][A-Z0-9_]*$/.test(type) ||
          !text.slice(start, end).isWellFormed() ||
          ("text" in hit && hit.text !== text.slice(start, end)))
        throw Error("Invalid privacy span");
      last = end;
      return {start, end, type, text: text.slice(start, end)};
    });
  };
}

export function resolveExtensions(options) {
  if (!("extensions" in options || "models" in options)) return options;
  const {extensions = ["privacy"], models = {}, ...rest} = options;
  if (!Array.isArray(extensions) || !extensions.length ||
      !Array.from(extensions).every(n => typeof n === "string" && !["pii","sans","hami","large"].includes(n)))
    throw TypeError("Choose extensions such as ['privacy'] or ['privacy', 'secrets']");
  if ("model" in rest || "classifiers" in rest) throw Error("Use models with extensions");
  if (!dictionary(models) || Object.keys(models).some(n => !extensions.includes(n)))
    throw Error("Models must belong to selected extensions");
  let {privacy = "pii", ...classifiers} = models;
  if (typeof privacy === "function") {
    rest[privacyDetector] = checked(privacy);
    privacy = "pii";
  }
  if (!["pii", "sans"].includes(privacy)) throw Error("Expected pii, sans or a local detection function for privacy");
  const names = extensions.map(n => n === "privacy" ? privacy : n);
  if (names.length === 1 && names[0] === privacy) return {...rest, model: privacy};
  return {...rest, model: names, classifiers};
}

export async function loadProtection(load, { model, classifiers = {}, thresholds = {}, ...options }) {
  const names = typeof model === "string" ? [model] : model;
  if (!Array.isArray(names) || !names.length || !Array.from(names).every(n =>
    typeof n === "string" && /^[a-z][a-z0-9_]*$/.test(n)))
    throw TypeError("Choose a model or a nonempty list of model names");
  const selected = new Set(names);
  if (selected.size !== names.length || selected.has("large") || selected.has("hami") ||
      (selected.has("pii") && selected.has("sans")))
    throw Error("Choose distinct protections and at most one PII detector");
  const custom = names.filter(n => !["pii","sans","secrets","profanity"].includes(n));
  if (!dictionary(classifiers) || Object.keys(classifiers).length !== custom.length ||
      custom.some(n => !Object.hasOwn(classifiers, n) || typeof classifiers[n] !== "function"))
    throw Error("Supply one local classifier per custom model, including toxicity");
  if (!dictionary(thresholds) || Object.keys(thresholds).some(n => !custom.includes(n)))
    throw Error("Thresholds require a selected classifier");
  const checks = custom.map(n => [n, classifiers[n], probability(Object.hasOwn(thresholds,n) ? thresholds[n] : 0.5)]);
  const packs = new Packs({secrets:selected.has("secrets"), profanity:selected.has("profanity")});
  const detector = names.find(n => n === "pii" || n === "sans");
  if (!detector && Object.keys(options).length) throw Error("PII options require a selected PII detector");
  const pii = detector ? await load({...options, model:detector}) : undefined;
  let closed = false;
  function protect(text) {
    if (closed) throw Error("Hami instance closed");
    const result = packs.protect(text, {pii});
    if (result.blocked) return result;
    for (const [name, classify, threshold] of checks) {
      const score = probability(classify(text));
      if (score >= threshold) {
        result.entities.push({type:name.toUpperCase(), start:0, end:text.length, score, action:"block"});
        result.blocked = true;
        result.text = null;
      }
    }
    return result;
  }
  const detect = text => protect(text).entities;
  return {
    protect, detect, detectMany: texts => texts.map(detect),
    close() { if (!closed) pii?.close?.(); closed = true; }
  };
}
