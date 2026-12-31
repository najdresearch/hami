// A public bulletin can carry a city heading, and a count can precede a
// street-project title. Only suppress a lone ambiguous span when the whole
// short message has that structure. Keep addresses and mixed records intact.
const arabicWords = String.raw`[ء-ي]+(?: +[ء-ي]+){0,3}`;
const area = String.raw`(?:حي|شارع|طريق|ميدان|منطقة) +${arabicWords} *[,،] *`;
const publicSite = String.raw`(?:مبنى +)?(?:المدرسة|المدارس|البلدية|المكتبة|المركز|المتحف|الحديقة|المستشفى|الجامعة|الجسر|المطار)`;
const civic = [
  // Public works, aggregate counts and costs.
  String.raw`مشروع (?:ترميم|تطوير|صيانة|توسعة|إنشاء|إصلاح|تحسين|تأهيل) (?:الطرق|الشوارع|الجسور|الحدائق|الأرصفة|الإنارة|المدارس|المرافق)(?: رقم \p{Nd}{1,7})?`,
  String.raw`عدد (?:المباني|المدارس|الحدائق|الشوارع|المرافق|المشاريع|الجسور) \p{Nd}{1,8}`,
  String.raw`(?:تكلفة|ميزانية)(?: المشروع)? \p{Nd}{1,8} (?:ريال|ريالا|ر\.س)`,
  // Facility status and public schedules.
  String.raw`${publicSite} (?:مغلق|مغلقة|مفتوح|مفتوحة|قيد الصيانة)`,
  String.raw`(?:موعد )?(?:زيارة|افتتاح|إغلاق|صيانة) ${publicSite}(?: غدا| اليوم| قريبا| مؤقتا)?`,
  String.raw`(?:حي|شارع|ميدان) (?:جديد|المدينة) ينتظر (?:افتتاح|توسعة|صيانة) ${publicSite}`,
];
// A neighborhood or street qualifier can itself describe a private home.
const privateContext =
  /(?:عنوان|منزل|سكن|بيتي|شقة|العميل|الموظف|المريض|المستفيد|إقامة|توصيل|تسليم|المقيم|عائل|الشخصي)/u;
const bulletin = new RegExp(
  String.raw`^(?:${area}){0,2}(?:${civic.join("|")})[.!]?$`,
  "u",
);
const englishBulletin =
  /^(?:road|park|school|bridge|library|street|municipal) (?:maintenance|repairs?|closures?|construction|improvements?|upgrades?)(?: project)?(?: #?\d{1,7}| today| tomorrow)?[.!]?$/i;
const streetTitle =
  / (?:drive|lane|street|avenue|road|boulevard|court|way|terrace|place|parkway)$/i;
const count =
  /^(?:please )?(?:review|audit|compare|count|check|summarize|process|archive) \p{Nd}{1,7}$/iu;
const reports =
  /^(?:reports|inspections|surveys|assessments|audits|work orders) (?:for|under|from) (?:project|programme|program|contract|phase|batch) (?:no\.? )?#?\p{Nd}{1,8}[.!]?$/iu;

export function applyLocationContext(text, spans) {
  const single = spans.length === 1;
  spans = spans.filter((h) => !isPublicUsage(text, h, single));
  if (!single) return spans;
  if (spans.length !== 1) return spans;
  if (isStandalonePublic(text, spans[0])) return [];
  if (text.length > 240 || /[\r\n]/.test(text)) return spans;
  const [hit] = spans;
  const before = text
    .slice(0, hit.start)
    .trim()
    .replace(/[ \t]+/g, " ");
  const tail = text
    .slice(hit.end)
    .replace(/[ \t]+/g, " ")
    .trimEnd();
  if (hit.type === "LOCATION" && !before) {
    const heading = tail.match(/^ *[,،:–—-] *(.*)$/u);
    if (heading) {
      const body = heading[1].replace(/[\u064b-\u065f\u0670]/gu, "");
      if (
        !privateContext.test(body) &&
        (bulletin.test(body) || englishBulletin.test(body))
      )
        return [];
    }
  }
  if (
    (hit.type === "PERSON" || hit.type === "LOCATION") &&
    streetTitle.test(hit.text) &&
    count.test(before) &&
    tail.startsWith(" ") &&
    reports.test(tail.trimStart())
  )
    return [];
  return spans;
}

export const publicPatterns = {
  bulletin,
  englishBulletin,
  privateContext,
  streetTitle,
  count,
  reports,
};

// Only disambiguate isolated hits. Never drop a component of a postal address.
export const standalone = {
  idiom:
    /(?:^|[\s،])(?:قدمت|تقدمت|اتصل|التأثير|إلزامي|مفروض|ردوا|رد|بحثت|دورت)[ \t]+$/u,
  following:
    /^[ \t]+(?:وظيف[ةه]|طلب|موقع|تطبيق|الخدم[ةه]|رابط|بخصوص)(?=[\s،.]|$)/u,
  venue:
    /(?:^|[\s،])(?:[وبفل]?(?:مستودع|مطار|ميناء|بلدية|مرور|مدارس|طرق|متحف|سوق)|(?:مقر|فرع) الشرك[ةه]|(?:مركز|مكتب) (?:خدمات|إيجار)|محكم[ةه] في|التحكيم في|مقر العمل|موقع المقر|مدينة المقر)[ \t]*[:：]?[ \t]+$/u,
  event:
    /(?:^|[\s،])(?:ال)?(?:حادث|حفل|مؤتمر|معرض|مهرجان|ندوة|مباراة|بطولة) في[ \t]+$/u,
  site: /(?:^|[\s،:])(?:[بلفو]?(?:مستودع|جامعة|جامعه|ميناء|مطار|مرور|بلدية|طرق|مدارس|محكمة|فرع|مكتب إيجار|مكتب ايجار+|مقر|صحراء)|الجهة|مقر العمل|مقر الجامعة)[: \t]+$/u,
  ending: /^[\s.،؛!?؟:|–—-]|^$/u,
  courtesy: /^(?:جزاكم|أبشري|شوف|يالله|مشكور|وصلني|ثبتوا|هناك|إي)$/u,
  dialogue:
    /(?:^|[\s،])(?:العميل|الموظف|الموظفة|العميلة|المتصل|المتحدث)[ \t]*[:：]?[ \t]+$/u,
  polite:
    /^(?:[ \t]+(?:الله|يا|والله|إشعار|اشعار|وما|بس|عساك|لوح[ةه])|،[ \t]*وما)/u,
  documentDate:
    /(?:تاريخ الإصدار|تاريخ النشر|تاريخ الطباعة|حرر في|تاريخ التقرير|تاريخ التعميم|الإصدار [ء-ي]+)[: \t]+$/u,
  department:
    /(?:^|\s)(?:أغلق|اغلق|استقبل|عالج|راجع|أنجز|انجز|سجل)[ \t]+(?:فريق|قسم|مركز|مكتب|إدارة|ادارة)[ \t]+[ء-ي ]{1,48}[ \t]+في[ \t]+$/u,
  total:
    /^[ \t]+[0-9٠-٩]+[ \t]+(?:طلبا|طلباً|طلب|شكوى|بلاغا|بلاغاً|حالة|معاملة)[.!؟]?$/u,
  aggregate:
    /(?:^|\s)(?:(?:closed|resolved|processed|received|handled|reviewed) [0-9]+ (?:cases|tickets|requests|reports|applications|complaints) in|(?:أغلق|اغلق|استقبل|عالج|راجع|أنجز|انجز|سجل)[ \t]+(?:فريق|قسم|مركز|مكتب|إدارة|ادارة)[ \t]+[ء-ي ]{1,48}[ \t]+[0-9٠-٩]+[ \t]+(?:طلبا|طلباً|طلب|شكوى|بلاغا|بلاغاً|حالة|معاملة)[ \t]+في)[ \t]+$/iu,
  branch:
    /(?:^|[\s،:])(?:[وبفل]?(?:فرع|مستودع|جامعة|جامعه|مطار|ميناء)|(?:وزارة|وزاره) (?:الصحة|الصحه|التعليم|التجارة|التجاره|النقل)|فرع (?:الوزارة|الوزاره|[ء-ي]+) في|مقر (?:الشركة|الشركه|المؤسسة|المؤسسه)[ \t]*[:：])[ \t]+$/u,
  company: /(?:^|[\s،:])(?:شرك[هة]|مؤسس[هة]|مجموع[هة]|مجمع)[ \t]+$/u,
  business:
    /^[ \t]+(?:للمقاولات|للتقنية|للتجاره|للتجارة|التجاري|الصناعي|للخدمات)(?=[\s،.!]|$)/u,
  outside: /(?:^|[\s،:])(?:خارج|برا|داخل)[ \t]+$/u,
  country:
    /^(?:السعودية|المملكة العربية السعودية|الكويت|البحرين|الإمارات|سلطنة عمان|قطر)$/u,
  mall: /^[ \t]+(?:مول|سنتر)(?=[\s،.!]|$)/u,
  address:
    /(?:عنوان|سكن|منزل|بيتي|توصيل|[يتأ]درس|دراستي|تسكن|إقامته|مقر سكن|التسليم|محل الإقامة|الميلاد|إقامتي|شقة|شارع|مبنى|حي[ \t]+|موقع العميل|موقع الموظف)/u,
  institution:
    /(?:^|[\s،:])(?:[وبف]?(?:مستشفى|جامعة|جامعه|مركز|مدينة|مطار|كلية|مدرسة)) (?:الملك|الأمير|الأميرة|الامير|الاميرة)[ \t]+$/u,
  namesake:
    /^(?:فيصل|فهد|خالد|سعود|عبدالله|عبدالعزيز|سلمان|سلطان|نورة)(?: التخصصي)?$/u,
  speaker:
    /(?:^|[\s،])(?:العميل|الموظف|الموظفة|العميلة|المتصل|المتحدث)[ \t]*[:：][ \t]*$/u,
  phrase: /^(?:شوف|جزاكم|وصلني|ثبتوا|يالله|أبشري|شكرا|شكراً|إي)$/u,
  preposition: /(?:^|[\s،])(?:بحثت|دورت|دخلت|ضغطت|رحت)[ \t]+$/u,
  object: /^[ \t]+(?:موقع|تطبيق|رابط|منصة|منصه|بوابة|بوابه)[ \t]+/u,
};
function isStandalonePublic(text, hit) {
  const p = standalone,
    left = text.slice(0, hit.start),
    right = text.slice(hit.end),
    v = hit.text;
  if (right && !/^[\s،.؟!؛:…-]/u.test(right)) return false;
  if (hit.type === "LOCATION") {
    if (p.address.test(text)) return false;
    return (
      (p.department.test(left) && p.total.test(right)) ||
      (p.aggregate.test(left) && /^[.!؟]?$/.test(right.trim())) ||
      p.branch.test(left) ||
      (p.company.test(left) && p.business.test(right)) ||
      (p.outside.test(left) && p.country.test(v)) ||
      (!left.trim() && p.mall.test(right))
    );
  }
  return (
    hit.type === "PERSON" &&
    ((p.institution.test(left) && p.namesake.test(v)) ||
      (p.speaker.test(left) && p.phrase.test(v)) ||
      (v === "علي" && p.preposition.test(left) && p.object.test(right)))
  );
}

function isPublicUsage(text, h, single) {
  const p = standalone,
    l = text.slice(Math.max(0, h.start - 80), h.start),
    r = text.slice(h.end, h.end + 36);
  if (
    h.type === "LOCATION" &&
    h.text === "الخبر" &&
    /^(?:ة|ات|ه)(?:[\s،.:]|$)/u.test(r)
  )
    return true;
  if (!p.ending.test(r)) return false;
  if (h.type === "DATE") return p.documentDate.test(l);
  if (h.type === "LOCATION")
    return (
      (p.venue.test(l) || p.event.test(l) || (single && p.site.test(l))) &&
      !p.address.test(l + r)
    );
  if (
    h.type === "PERSON" &&
    h.text === "علي" &&
    p.idiom.test(l) &&
    p.following.test(r)
  )
    return true;
  return (
    h.type === "PERSON" &&
    ((p.institution.test(l) && p.namesake.test(h.text)) ||
      (p.dialogue.test(l) && p.courtesy.test(h.text) && p.polite.test(r)))
  );
}
