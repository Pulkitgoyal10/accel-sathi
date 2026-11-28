/**
 * src/domain/productTerms.ts
 * The words small-business owners type for what the catalogue sells (English, romanised Hindi,
 * Hindi, Punjabi). It only FINDS products for chat, search and the free-text box. It never decides
 * price or eligibility: those stay with the catalogue and the rules.
 * Pure TypeScript: no I/O.
 */

interface Entry {
  /** Best match first. */
  ids: readonly string[];
  /** A general word ("internet"): the rules engine should choose, not the word. */
  broad?: boolean;
  terms: readonly string[];
}

const ENTRIES: readonly Entry[] = [
  { ids: ["P01"], terms: ["biz fibre 100", "biz fiber 100", "fibre 100", "fiber 100", "100 mbps fibre", "100 mbps fiber"] },
  { ids: ["P02"], terms: ["biz fibre 300", "biz fiber 300", "fibre 300", "fiber 300", "300 mbps"] },
  { ids: ["P03"], terms: ["biz fibre 1g", "biz fiber 1g", "fibre 1g", "fiber 1g", "1 gbps", "1gbps", "gigabit"] },
  { ids: ["P01", "P02", "P03"], broad: true, terms: ["biz fibre", "biz fiber"] },
  {
    ids: ["P04"],
    terms: ["biz 5g airfiber", "5g airfiber", "airfiber", "airfibre", "air fiber", "air fibre", "5g broadband", "5g internet", "wireless internet", "wireless broadband", "एयरफाइबर", "ਏਅਰਫਾਈਬਰ"],
  },
  { ids: ["P05"], terms: ["internet leased line 20", "leased line 20"] },
  { ids: ["P06"], terms: ["internet leased line 100", "leased line 100"] },
  { ids: ["P05", "P06"], terms: ["internet leased line", "leased line", "leaseline", "lease line", "dedicated internet", "dedicated line", "लीज्ड लाइन", "ਲੀਜ਼ਡ ਲਾਈਨ"] },
  { ids: ["P07"], terms: ["business postpaid 299", "postpaid 299"] },
  { ids: ["P08"], terms: ["business postpaid 599", "postpaid 599"] },
  {
    ids: ["P07", "P08"],
    broad: true,
    terms: ["business postpaid", "postpaid", "sim card", "sim cards", "sim", "sims", "mobile plan", "mobile plans", "mobile connection", "mobile number", "mobile line", "mobile lines", "mobile sim", "सिम", "मोबाइल", "पोस्टपेड", "ਸਿਮ", "ਮੋਬਾਈਲ", "ਪੋਸਟਪੇਡ"],
  },
  {
    ids: ["P09"],
    terms: ["backup 4g 5g failover", "failover", "fail over", "backup internet", "internet backup", "backup connection", "backup router", "router", "routers", "राउटर", "ਰਾਊਟਰ"],
  },
  { ids: ["P10"], terms: ["managed sd wan", "sd wan", "sdwan"] },
  { ids: ["P11"], terms: ["static ip", "fixed ip", "public ip", "स्टैटिक आईपी", "ਸਟੈਟਿਕ ਆਈਪੀ"] },
  {
    ids: ["P12"],
    terms: ["cloud telephony", "telephony", "sip trunk", "sip", "ivr", "landline", "land line", "calling line", "calling lines", "calling", "call recording", "phone line", "phone lines", "telephone", "office phone", "pbx", "epabx", "कॉलिंग", "लैंडलाइन", "फोन लाइन", "ਕਾਲਿੰਗ", "ਲੈਂਡਲਾਈਨ", "ਫੋਨ ਲਾਈਨ"],
  },
  { ids: ["P13"], terms: ["toll free number", "toll free", "tollfree", "1800 number", "टोल फ्री", "ਟੋਲ ਫਰੀ"] },
  { ids: ["P14"], terms: ["business sms", "bulk sms", "sms pack", "sms", "bulk message", "bulk messages", "text message", "text messages", "एसएमएस", "ਐਸਐਮਐਸ"] },
  { ids: ["P15"], terms: ["whatsapp business api", "whatsapp business", "whatsapp api", "whatsapp", "whats app", "व्हाट्सएप", "व्हाट्सऐप", "ਵਟਸਐਪ"] },
  {
    ids: ["P16"],
    terms: ["cloud email", "office suite", "business email", "company email", "email id", "email", "emails", "e mail", "mail id", "microsoft 365", "office 365", "ms office", "google workspace", "gsuite", "video meeting", "video meetings", "ईमेल", "ਈਮੇਲ"],
  },
  { ids: ["P17"], terms: ["cloud backup", "data backup", "backup", "back up", "बैकअप", "ਬੈਕਅੱਪ"] },
  { ids: ["P18"], terms: ["website", "web site", "websites", "domain", "web hosting", "hosting", "वेबसाइट", "डोमेन", "ਵੈੱਬਸਾਈਟ", "ਵੈਬਸਾਈਟ"] },
  {
    ids: ["P19"],
    terms: ["cloud pos", "pos machine", "pos", "point of sale", "billing software", "billing machine", "billing system", "billing", "bill software", "bill machine", "payment machine", "swipe machine", "card machine", "inventory software", "inventory", "बिलिंग", "बिल मशीन", "बिल सॉफ्टवेयर", "ਬਿਲਿੰਗ", "ਬਿੱਲ ਮਸ਼ੀਨ"],
  },
  { ids: ["P20"], terms: ["endpoint security", "endpoint", "antivirus", "anti virus", "ransomware", "malware", "virus protection", "एंटीवायरस", "ਐਂਟੀਵਾਇਰਸ"] },
  { ids: ["P21"], terms: ["managed firewall", "firewall", "fire wall", "network security", "फायरवॉल", "ਫਾਇਰਵਾਲ"] },
  { ids: ["P22"], terms: ["secure wifi", "guest wifi", "customer wifi", "wifi access point", "access point", "guest network"] },
  { ids: ["P22", "P01", "P04"], broad: true, terms: ["wifi", "वाईफाई", "ਵਾਈਫਾਈ"] },
  {
    ids: ["P23"],
    terms: ["cloud cctv", "cctv", "camera", "cameras", "surveillance", "security camera", "कैमरा", "कैमरे", "सीसीटीवी", "ਕੈਮਰਾ", "ਕੈਮਰੇ", "ਸੀਸੀਟੀਵੀ"],
  },
  { ids: ["P21", "P20", "P23"], broad: true, terms: ["cyber security", "cybersecurity", "cyber attack", "hacker", "hackers", "hacking", "security", "सिक्योरिटी", "ਸਿਕਿਓਰਿਟੀ"] },
  { ids: ["P24"], terms: ["machine monitoring", "energy monitoring", "iot sensor", "sensor", "sensors", "iot", "मशीन मॉनिटरिंग"] },
  { ids: ["P25"], terms: ["fleet tracker", "fleet tracking", "fleet", "gps tracker", "gps tracking", "gps", "vehicle tracker", "vehicle tracking", "gaadi tracking", "gadi tracking", "वाहन ट्रैकिंग", "गाड़ी ट्रैकिंग", "ਵਾਹਨ ਟਰੈਕਿੰਗ"] },
  {
    ids: ["P01", "P02", "P04"],
    broad: true,
    terms: ["internet connection", "internet", "broadband", "broad band", "fibre", "fiber", "net connection", "net chahiye", "ke liye net", "net lagwana", "net lagana", "इंटरनेट", "ब्रॉडबैंड", "फाइबर", "ਇੰਟਰਨੈੱਟ", "ਇੰਟਰਨੈਟ", "ਬ੍ਰਾਡਬੈਂਡ", "ਬਰਾਡਬੈਂਡ", "ਫਾਈਬਰ"],
  },
  { ids: ["P16", "P17", "P19"], broad: true, terms: ["cloud", "software", "क्लाउड", "सॉफ्टवेयर", "ਕਲਾਉਡ", "ਸਾਫਟਵੇਅਰ"] },
];

/** One spelling for text and terms: lower case, no nukta, ASCII digits, split words joined. */
export function normalizeTerms(text: string): string {
  return text
    .normalize("NFKC")
    .replace(/[​-‍﻿]/g, "")
    .normalize("NFD")
    .replace(/[़਼]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (c) => String(c.charCodeAt(0) - 0x0966))
    .replace(/[੦-੯]/g, (c) => String(c.charCodeAt(0) - 0x0a66))
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .replace(/\bwi fi\b/g, "wifi")
    .replace(/\bcc tv\b/g, "cctv")
    .replace(/वाई फाई/g, "वाईफाई")
    .replace(/ਵਾਈ ਫਾਈ/g, "ਵਾਈਫਾਈ")
    .trim();
}

const LATIN = /^[a-z0-9 ]+$/;

interface Compiled {
  entry: number;
  term: string;
}

/** Longest first, and a matched span is used up: "backup internet" is not also "backup". */
const TERMS: readonly Compiled[] = ENTRIES.flatMap((e, entry) => e.terms.map((t) => ({ entry, term: normalizeTerms(t) }))).sort(
  (a, b) => b.term.length - a.term.length
);

const FUZZY: readonly Compiled[] = TERMS.filter((t) => /^[a-z]{5,}$/.test(t.term));

/** Ordinary words one letter away from a product word. */
const NOT_TYPOS = new Set(["calling", "filing", "falling", "willing", "build", "cloudy", "fiver", "viber", "sensex", "domains", "mobile", "emails", "internal", "interval"]);

/** True when b is a with one letter added, dropped, changed or two neighbours swapped. */
function oneEdit(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length === b.length) {
    if (a.slice(i + 1) === b.slice(i + 1)) return true;
    return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

export interface ProductMatch {
  /** Every product the words point to, in the order they were typed. */
  productIds: string[];
  /** The best product for each specific (not general) thing that was named. */
  picks: string[];
  /** For search: general words stop counting once something specific is named. */
  narrowedIds: string[];
}

/** "email me the quote" or "my email is …" is about the person, not the email product. */
const CONTACT_EMAIL = /\b(my (e ?mail|mail)( id)? (is|address)( removed)?|(e ?mail|mail) (me|us|it|them)|(send|bhej\w*) (me )?(an? )?(e ?mail))\b/g;

export function findProducts(text: string): ProductMatch {
  const clean = normalizeTerms(text).replace(CONTACT_EMAIL, " ");
  if (clean === "bill" || clean === "बिल" || clean === "ਬਿੱਲ") return { productIds: ["P19"], picks: ["P19"], narrowedIds: ["P19"] };

  let rest = ` ${clean} `;
  const hits: Array<{ at: number; entry: number }> = [];
  for (const { entry, term } of TERMS) {
    // Latin terms match whole words; Hindi and Punjabi words take suffixes, so any position counts.
    const needle = LATIN.test(term) ? ` ${term} ` : term;
    const at = rest.indexOf(needle);
    if (at === -1) continue;
    hits.push({ at, entry });
    // Used-up text is blanked at the same length, so positions stay in typing order.
    rest = rest.split(needle).join(LATIN.test(term) ? ` ${"|".repeat(term.length)} ` : "|".repeat(term.length));
  }
  for (const m of rest.matchAll(/[a-z]{5,}/g)) {
    const word = m[0];
    if (NOT_TYPOS.has(word)) continue;
    const near = FUZZY.find((t) => t.term[0] === word[0] && oneEdit(word, t.term));
    if (near) hits.push({ at: m.index, entry: near.entry });
  }

  hits.sort((a, b) => a.at - b.at);
  const productIds = new Set<string>();
  const picks = new Set<string>();
  const specific = new Set<string>();
  for (const { entry } of hits) {
    const e = ENTRIES[entry];
    for (const id of e.ids) productIds.add(id);
    if (e.broad) continue;
    picks.add(e.ids[0]);
    for (const id of e.ids) specific.add(id);
  }
  return { productIds: [...productIds], picks: [...picks], narrowedIds: [...(specific.size ? specific : productIds)] };
}
