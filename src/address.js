import { applyLocationContext } from "./location-context.js";
import { englishUnit, arabicBuilding } from "./address-order.js";
// Require building number + street grammar + a locality and postcode.
// Without a postcode require an explicit address label and two locality parts.
const word = String.raw`[\p{L}\p{M}]+(?:[-'’][\p{L}\p{M}]+)*`;
const words = String.raw`${word}(?:[ \t]+${word}){0,5}`;
const separator = String.raw`(?:[ \t]*[,،][ \t]*(?:\r?\n[ \t]*)?|[ \t]+[-–—][ \t]+)`;
const street = String.raw`(?:${words}[ \t]+(?:street|road|lane|avenue|drive|boulevard|court|way|circle|place|terrace|highway|parkway|st|rd|ln|ave|dr|blvd|ct|pl)\.?|(?:شارع|طريق|جادة|ممر)[ \t]+${words})`;
const unit = String.raw`(?:(?:apt\.?|suite|flat|unit|شقة|وحدة|مكتب)[ \t]*#?\p{Nd}{1,4}[A-Z]?${separator})?`;
const boundary = String.raw`(?<![\p{L}\p{N}_+./-])`;
const building = String.raw`(?:(?:building|bldg\.?|مبنى|عمارة)[ \t]+(?:no\.?[ \t]+)?#?\p{Nd}{1,5}(?:${separator}|[ \t]+)|\p{Nd}{1,5}[ \t]+)`;
// A leading unit is accepted only when followed by a full numbered address.
const leadingUnit = String.raw`(?:${englishUnit}(?:${separator}|[ \t]+|\r?\n[ \t]*))?`;
const prefix = boundary + leadingUnit + building + street + separator + unit;
const locality = String.raw`(?:${words}${separator}){0,2}${words}`;
const postal = String.raw`[ \t]+\p{Nd}{5}(?:-\p{Nd}{4})?(?![\p{L}\p{N}_-])`;
const country = String.raw`(?:${separator}(?:(?:Kingdom of )?Saudi Arabia|KSA|المملكة العربية السعودية|السعودية)(?![\p{L}\p{N}]))?`;
// Anchor the left edge on the district separator. Do not absorb preceding prose.
const city = String.raw`(?:مدينة[ \t]+)?(?:المدينة المنورة|مكة المكرمة|حفر الباطن|خميس مشيط|الجبيل الصناعية|ينبع الصناعية|رأس تنورة|وادي الدواسر|[ء-ي][ء-ي\u064b-\u065f]{2,22})`;
const reverseUnit = String.raw`(?:${separator}(?:شقة|وحدة|مكتب)(?:[ \t]+رقم)?[ \t]*\p{Nd}{1,4})?`;
const reversePost = String.raw`(?:${separator}|[ \t]+)(?:(?:الرمز البريدي|رمز بريدي)[ \t]*:?[ \t]*)?\p{Nd}{5}(?:-\p{Nd}{4})?(?![\p{L}\p{N}_-])`;
const reverse = new RegExp(
  String.raw`${boundary}${city}${separator}حي[ \t]+${words}${separator}(?:شارع|طريق|جادة|ممر)[ \t]+${words}${separator}${arabicBuilding}(?![\p{L}\p{N}])${reverseUnit}(?:${reversePost})?${country}`,
  "gu",
);
const complete = new RegExp(prefix + locality + postal + country, "giu");
// Without a building number require an explicit district and a postal code.
const district = String.raw`(?:حي[ \t]+${words}|${words}[ \t]+District)`;
const districtLine = new RegExp(
  boundary +
    "(?=شارع|طريق|جادة|ممر)" +
    street +
    separator +
    district +
    separator +
    words +
    postal +
    country,
  "giu",
);
const englishDistrict = new RegExp(
  String.raw`(?:^(?![^,،\n]{0,80}\b(?:to|from|at)\b)|[:|]|\b(?:to|from|at)\b)[ \t]*(${street}${separator}${district}${separator}${words}${postal}${country})`,
  "gimu",
);
const labelled = new RegExp(
  String.raw`(?:\baddress|العنوان|عنوان السكن|عنوان التوصيل)[ \t]*[:：][ \t]*(${prefix}${words}${separator}${words})(?=[ \t]*(?:[|;؛.!؟\r\n]|$))`,
  "giu",
);

export const postalPatterns = [
  complete,
  reverse,
  districtLine,
  englishDistrict,
  labelled,
];
export const exclusions = [
  /(?:[,،]\s*)(?:ticket|invoice|case|order|ref|code|report|contract|رقم|الطلب|البلاغ|الفاتورة|العقد)(?:\s|$)/iu,
  /\b(?:miles?|kilometers?|metres?|meters?)\s+of\b/iu,
];
export function addressSpans(text, spans) {
  const found = [];
  for (const pattern of postalPatterns) {
    for (const match of text.matchAll(pattern)) {
      const value = match[1] ?? match[0];
      // A year or count and a document number can resemble a postal address.
      if (exclusions.some((pattern) => pattern.test(value))) continue;
      const end = match.index + match[0].length;
      found.push({
        start: end - value.length,
        end,
        type: "ADDRESS",
        text: value,
      });
    }
  }
  if (!found.length) return applyLocationContext(text, spans);
  // Don't truncate a detector hit extending beyond an address boundary.
  const merged = [];
  let i = 0;
  for (const hit of found.sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (merged.at(-1)?.end > hit.start) continue;
    while (i < spans.length && spans[i].end <= hit.start)
      merged.push(spans[i++]);
    let j = i;
    while (j < spans.length && spans[j].start < hit.end) j++;
    if (j > i && (spans[i].start < hit.start || spans[j - 1].end > hit.end))
      continue;
    merged.push(hit);
    i = j;
  }
  return merged.concat(spans.slice(i));
}

// Contextual SDK grammar. Order only breaks ties between coextensive fields.
export const enterprise = {
  jwt: /eyJ[A-Za-z0-9٠-٩_-]{6,}\.[A-Za-z0-9٠-٩_-]{5,}\.[A-Za-z0-9٠-٩_-]{6,}/gu,
  medicine:
    /مستشف|صيدلي|عياد|تشخيص|الطب|صحي|الصحة|الصحه|المريض|مريض|علاج|طبيب|تأمين|تقرير طب|ملف|clinic|medical|patient|\bmrn\b/iu,
  staff:
    /وظيف|موظ|توظيف|العمل|العمال|التطوير|مهندس|موارد|الإدار|القسم|الرواتب|التعيين|المستخدم|[Ee]mployee|[Ss]taff|payroll|personnel/iu,
  auth: /تحقق|تأكيد|كود|[ر]مز|سر[يها]|وصلني|يدخل|تسجيل|أرسل|جوال|أبشر|سري|[Bb]adge|passcode|otp|verification/iu,
  card: /كرت|صراف|بطاق|ائتمان|[Cc]ard|cvv|cvc|pin code/iu,
  money:
    /^[ \t]*(?:ريال|ر\.س|[Ss][Aa][Rr]|دولار|درهم|دينار|%|٪|كلم|كم |طلب|نساء|حالة|شخص|بلاغ|معاملة|[Kk][Gg]|متر)|^[.,،][0-9]/u,
  amount:
    /(?:سعر|المبلغ|ميزانية|الميزانية|بتكلفة|تكلفة|قيمة|عدد|راتب|بمبلغ|[Pp]rice|[Aa]mount|[Bb]udget|[Ss]alary|[Ss][Aa][Rr])[: \t]*$/u,
  code: /[A-Z]{1,5}-[0-9٠-٩]{4,8}|[0-9٠-٩]{3,9}/gu,
  digit: /[0-9٠-٩]/u,
  bankField:
    /\b(?:account|banking|bank field|for the bank|bank is|correct bank|as (?:the|its) bank|bank name|transfer|payroll|iban|beneficiary|remittance|payment|routing|bank[:=])/iu,
  bank: /\b(?:Bank [A-Z][a-zA-Z]{2,}|Banque [A-Z][a-zA-Z]+ [A-Z][a-zA-Z]+|(?:[A-Z][a-zA-Z0-9]+ ){1,4}Bank(?: Saudi Arabia)?)\b/gu,
  tzField: /\b(?:time[ -]?zone|tzid|utc offset)\b/iu,
  zone: /\b(?:(?:Asia|America|Europe|Pacific|Australia|Africa|Atlantic|Indian)\/[A-Za-z_]+(?:\/[A-Za-z_]+)?|UTC[+-][0-9]{2}:[0-9]{2})\b/gu,
  secretContext:
    /مرور|باسورد|كلم[هة]\s*سر|سري|تسجيل|دخول|ادخل|مفتاح|مصادق|تسريب|حساب|لوح[ةه]|تشفير|خادم|مستخدم|توقيع|password|log[ -]?in|secret|credential|passphrase|api.?key|token|access.key/iu,
  token: /[A-Za-z0-9٠-٩_$@#!%&*+~-]{7,160}/gu,
  strong:
    /[!@#$%&*~]|[A-Za-z]{3,}[_$!]?[0-9٠-٩]{3,}|[A-Za-z0-9]{4,}_[A-Za-z0-9]{4,}/u,
  spoken:
    /(?:(?:صفر|واحد|واحده|[اإ]ثنين|اتنين|ثلاث[ةه]|تلات[ةه]|[اأ]ربع[ةه]|خمس[ةه]|ست[ةه]|سبع[ةه]|[ثت]ماني[ةه]|تسع[ةه])[ \t]+){3,7}(?:صفر|واحد|واحده|[اإ]ثنين|اتنين|ثلاث[ةه]|تلات[ةه]|[اأ]ربع[ةه]|خمس[ةه]|ست[ةه]|سبع[ةه]|[ثت]ماني[ةه]|تسع[ةه])/gu,
  db: /(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|mssql):\/\/[^\s"'<>]+|(?:Server|Host|Data Source)=[^\r\n"']{1,240}?;[^\r\n"']{1,160}?(?:Password|Pwd)=[^\s"']+/giu,
};
function enrich(text, hits) {
  const p = enterprise,
    extra = [];
  function scan(rx, choose) {
    for (const m of text.matchAll(rx)) {
      const a = m.index,
        v = m[0],
        b = a + v.length,
        left = text.slice(Math.max(0, a - 60), a),
        right = text.slice(b, b + 32);
      if (
        (rx !== p.db &&
          !(rx === p.code && v.includes("-")) &&
          /[A-Za-z0-9٠-٩_]$/.test(left)) ||
        /^[A-Za-z0-9٠-٩_]/.test(right)
      )
        continue;
      const type = choose(v, left, right);
      if (type) extra.push({ start: a, end: b, text: v, type });
    }
  }
  const arabic = /[ء-ي]/.test(text),
    medical = p.medicine.test(text),
    staff = p.staff.test(text),
    auth = p.auth.test(text),
    card = p.card.test(text);
  scan(p.code, (v, l, r) => {
    if (
      p.money.test(r) ||
      p.amount.test(l) ||
      /[0-9٠-٩][\/-]$/.test(l) ||
      /^[\/-][0-9٠-٩]/.test(r)
    )
      return;
    if (/^(?:INV|RFC|ISO|ISBN|CVE)-/i.test(v) && !staff) return;
    if (v.includes("-")) return staff ? "EMPLOYEE_ID" : "RECORD";
    if (v.length >= 7 && medical) return "MEDICAL_RECORD";
    if (v.length >= 5 && staff) return "EMPLOYEE_ID";
    if (v.length === 3 && card) return "CVV";
    if (v.length === 4 && /^(?:19|20|14|١٩|٢٠|١٤)/.test(v) && !p.auth.test(l))
      return;
    if (v.length === 4 && (/مرجع[ :]*$/.test(l) || /سحب/.test(r))) return "PII";
    if (v.length === 4 && card) return "PIN";
    if (v.length >= 4 && v.length <= 6 && auth) return "OTP";
    if (v.length >= 5 && arabic && !/[0-9٠-٩][.,،]$/.test(l)) return "RECORD";
  });
  if (p.bankField.test(text)) scan(p.bank, () => "ORG");
  if (p.tzField.test(text)) scan(p.zone, () => "PII");
  scan(p.jwt, () => "TOKEN");
  scan(p.db, () => "DB_CONNECTION");
  scan(p.spoken, () => "OTP");
  const secret = p.secretContext.test(text);
  scan(p.token, (v, l, r) => {
    if (
      v.length >= 20 &&
      secret &&
      /[A-Za-z]/.test(v) &&
      /مفتاح|api|secret/i.test(l)
    )
      return "API_KEY";
    if (
      !/[A-Za-z]/.test(v) ||
      !p.digit.test(v) ||
      /[.@]$/.test(l) ||
      /^[@]/.test(r)
    )
      return;
    if (v.length >= 20) return "API_KEY";
    if (
      (secret ||
        /[!@$#%*]/.test(v) ||
        (/^[A-Za-z]{4,}[0-9٠-٩]{4,}[A-Za-z]*$/.test(v) && arabic)) &&
      p.strong.test(v)
    )
      return "PASSWORD";
  });
  if (!extra.length) return hits;
  const result = [];
  for (const item of [...hits, ...extra].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  )) {
    const prev = result.at(-1);
    if (!prev || item.start >= prev.end) result.push(item);
    else if (item.end > prev.end)
      result[result.length - 1] = {
        start: prev.start,
        end: item.end,
        type: "PII",
        text: text.slice(prev.start, item.end),
      };
  }
  return result;
}
export function contextualSpans(text, hits) {
  return enrich(text, addressSpans(text, hits));
}
