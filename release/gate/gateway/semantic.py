"""Request-local semantic aliases. Only approved variants can unlock a value."""

import re
import secrets
import unicodedata

import guard
from hami.spoof import TYPES

NAMES = (
    ("Lina", "لينا"),
    ("Omar", "عمر"),
    ("Hana", "هناء"),
    ("Sami", "سامي"),
    ("Dana", "دانا"),
    ("Rami", "رامي"),
    ("Mira", "ميرا"),
    ("Nabil", "نبيل"),
    ("Rana", "رنا"),
    ("Fadi", "فادي"),
    ("Reem", "ريم"),
    ("Tariq", "طارق"),
    ("Nora", "نورا"),
    ("Adel", "عادل"),
    ("Dina", "دينا"),
    ("Ziad", "زياد"),
    ("Amal", "أمل"),
    ("Yara", "يارا"),
    ("Salma", "سلمى"),
    ("Huda", "هدى"),
    ("Maha", "مها"),
    ("Leen", "لين"),
    ("Ruba", "ربى"),
    ("Safa", "صفاء"),
    ("Nada", "ندى"),
    ("Laila", "ليلى"),
    ("Jana", "جنى"),
    ("Farah", "فرح"),
    ("Hala", "هلا"),
    ("Rania", "رانيا"),
    ("Lama", "لمى"),
    ("Dalia", "داليا"),
    ("Khalid", "خالد"),
    ("Anas", "أنس"),
    ("Saif", "سيف"),
    ("Bilal", "بلال"),
    ("Hadi", "هادي"),
    ("Bader", "بدر"),
    ("Fahad", "فهد"),
    ("Adam", "آدم"),
    ("Hasan", "حسن"),
    ("Nader", "نادر"),
    ("Rayan", "ريان"),
    ("Zain", "زين"),
    ("Malik", "مالك"),
    ("Karim", "كريم"),
    ("Walid", "وليد"),
    ("Samir", "سمير"),
)
LAST = (
    ("Saber", "صابر"),
    ("Fares", "فارس"),
    ("Nasser", "ناصر"),
    ("Kamal", "كمال"),
    ("Jaber", "جابر"),
    ("Rashid", "راشد"),
    ("Farid", "فريد"),
    ("Zaki", "زكي"),
    ("Mansour", "منصور"),
    ("Jawad", "جواد"),
    ("Taher", "طاهر"),
    ("Salim", "سليم"),
    ("Saeed", "سعيد"),
    ("Fawzi", "فوزي"),
    ("Nouri", "نوري"),
    ("Hamad", "حمد"),
    ("Bashir", "بشير"),
    ("Reda", "رضا"),
    ("Sharif", "شريف"),
    ("Abbas", "عباس"),
    ("Hamza", "حمزة"),
    ("Jamal", "جمال"),
    ("Naim", "نعيم"),
    ("Ismail", "إسماعيل"),
)
CITIES = (
    ("Dammam", "الدمام"),
    ("Abha", "أبها"),
    ("Yanbu", "ينبع"),
    ("Tabuk", "تبوك"),
    ("Jizan", "جازان"),
    ("Taif", "الطائف"),
    ("Riyadh", "الرياض"),
    ("Jeddah", "جدة"),
    ("Khobar", "الخبر"),
    ("Buraidah", "بريدة"),
    ("Hail", "حائل"),
    ("Arar", "عرعر"),
    ("Najran", "نجران"),
    ("Unaizah", "عنيزة"),
    ("Medina", "المدينة"),
    ("Sakaka", "سكاكا"),
)
AR = re.compile("[ء-ي]")


def norm(s):
    return "".join(
        str(unicodedata.decimal(c)) if c.isdecimal() else c
        for c in guard.normalize(s)
        if c.isalnum() and c != "ـ"
    )


def contact_match(name, local):
    first = name.split()[0]
    if local in (norm(name), norm(first)):
        return True
    if not AR.search(first) or not local.isascii():
        return False
    # Link a unique consonant match only within the same contact record.
    consonants = norm(first).translate(
        str.maketrans(
            "بتثجحخدذرزسشصضطظعغفقكلمنه", "bttjhkddrzsssdtzagfqklmnh", "اأإآىيوة"
        )
    )
    return len(consonants) >= 3 and re.sub("[aeiou]", "", local) == consonants


def safe(ok):
    if not ok:
        raise guard.GuardBlock()


def shuffled(pool):
    return secrets.SystemRandom().sample(pool, len(pool))


def row_links(messages, token):
    """A single explicit person/email pair takes precedence over spelling heuristics."""
    links = {}
    for msg in messages:
        for line in msg["content"].splitlines():
            hits = list(token.finditer(line))
            if len(hits) != 2 or {m[1] for m in hits} != {"PERSON", "EMAIL"}:
                continue
            if not re.fullmatch(
                r"\s*(?:\||<|,|،|—|-)\s*", line[hits[0].end() : hits[1].start()]
            ):
                continue
            row = {m[1]: m[0] for m in hits}
            links.setdefault(row["EMAIL"], set()).add(row["PERSON"])
    return links


class SemanticMap(guard.Vault):
    def __init__(self):
        super().__init__()
        self.variants = guard.Vault()

    def clear(self):
        super().clear()
        self.variants.clear()

    def add(self, alias, original, variants):
        safe(alias not in self)
        self.seal(alias, original)
        if alias.startswith("+1-202-555-"):
            for prefix in ("+1", "1"):
                for region in ("202", "(202)"):
                    for sep in ("", " ", "-", "."):
                        variants.append(
                            (sep.join((prefix, region, "555", alias[-4:])), original)
                        )
        # Only accept exact digit-script equivalents of issued structured aliases.
        if re.fullmatch(
            r"(?:[+0-9][0-9 .()-]{6,}|[A-Z]{2}[0-9]{2}[A-Z0-9 ]{10,}|REF-[A-F0-9]{12})",
            alias,
        ):
            for key, value in [(alias, original), *variants]:
                for digits in ("٠١٢٣٤٥٦٧٨٩", "۰۱۲۳۴۵۶۷۸۹"):
                    variants.append(
                        (key.translate(str.maketrans("0123456789", digits)), value)
                    )
        for key, value in [(alias, original), *variants]:
            key = key.casefold()
            if key in self.variants:
                safe(self.variants[key] == value)
            else:
                self.variants.seal(key, value)


def generate(session, messages, source, token):
    result = SemanticMap()
    forbidden = [
        norm(x)
        for x in [
            source,
            *session.policy.get("blacklist", []),
            *session.policy.get("deny", []),
            *session.policy["literals"],
        ]
    ]
    words = {norm(x) for x in re.findall(r"\w+", source)}
    words.update(
        norm(x)
        for v in session.policy.get("blacklist", [])
        for x in re.findall(r"\w+", v)
    )

    def allowed(*values):
        for v in values:
            k = norm(v)
            if not k or k in words or any(k in f or (f and f in k) for f in forbidden):
                return False
        return True

    records = [(t, token.fullmatch(t)[1], v) for t, v in session.originals.items()]
    safe(len(records) <= 256)
    forbidden.extend(norm(v) for _, _, v in records if len(norm(v)) >= 4)
    aliases = {}
    people = {}
    links = row_links(messages, token)
    used = set()
    try:
        for t, kind, v in records:
            if kind not in ("PERSON", "NAME"):
                continue
            pieces = v.split()
            if len(pieces) == 1:
                continue
            for first in shuffled(NAMES):
                if first in used or not allowed(*first):
                    continue
                last = next((x for x in shuffled(LAST) if allowed(*x)), None)
                if not last:
                    continue
                pair = [a + " " + b for a, b in zip(first, last, strict=True)]
                idx = int(bool(AR.search(v)))
                if not allowed(*pair):
                    continue
                aliases[t] = pair[idx]
                result.add(
                    pair[idx],
                    v,
                    [(x, v) for x in pair] + [(x, pieces[0]) for x in first],
                )
                people[t] = (v, first)
                used.add(first)
                break
            safe(t in aliases)
        # Resolve first-name-only records before their email, even for email-first rows.
        for t, kind, v in sorted(records, key=lambda r: r[1] == "EMAIL"):
            if t in aliases:
                continue
            idx = int(bool(AR.search(v)))
            variants = []
            alias = None
            if kind in ("PERSON", "NAME"):
                matches = [
                    f for name, f in people.values() if norm(name.split()[0]) == norm(v)
                ]
                if len(matches) == 1:
                    first = matches[0]
                else:
                    first = next(
                        (x for x in shuffled(NAMES) if x not in used and allowed(*x)),
                        None,
                    )
                safe(first)
                used.add(first)
                people[t] = (v, first)
                alias = first[idx]
                variants = [(x, v) for x in first]
            elif kind == "EMAIL":
                local = norm(v.partition("@")[0])
                matches = [
                    f
                    for name, f in people.values()
                    if contact_match(name, local)
                    and any(name in row and v in row for row in source.split("\n\n"))
                ]
                if t in links:
                    safe(len(links[t]) == 1)
                    matches = [people[x][1] for x in links[t] if x in people]
                pool = matches if len(matches) == 1 else []
                for first in pool + [
                    x for x in shuffled(NAMES) if x not in used and allowed(*x)
                ]:
                    email = first[0].lower() + "@example.org"
                    if allowed(email) and email not in result:
                        alias = email
                        used.add(first)
                        break
            elif kind == "PHONE":
                alias = next(
                    (
                        x
                        for i in shuffled(range(100))
                        if allowed(x := f"+1-202-555-01{i:02d}") and x not in result
                    ),
                    None,
                )
            elif kind == "LOCATION":
                pair = next(
                    (
                        x
                        for x in shuffled(CITIES)
                        if allowed(*x)
                        and all(a.casefold() not in result.variants for a in x)
                    ),
                    None,
                )
                safe(pair)
                alias = pair[idx]
                variants = [(x, v) for x in pair]
            else:
                item = {
                    "type": kind if kind in TYPES else "PII",
                    "text": v,
                    "start": 0,
                    "end": len(v),
                }
                candidate = session.engine._spoofer.replace(v, [item])
                if allowed(candidate) and candidate not in result:
                    alias = candidate
            safe(alias)
            aliases[t] = alias
            result.add(alias, v, variants)
        for msg in messages:
            msg["content"] = token.sub(lambda m: aliases[m[0]], msg["content"])
        # Also catch a missed literal or a collision formed across adjacent spans.
        wire = norm("".join(m["content"] for m in messages))
        for entry in session.policy.get("blacklist", []):
            key = norm(entry)
            safe(key and key not in wire)
        return result
    except Exception:
        result.clear()
        raise
