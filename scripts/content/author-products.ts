/**
 * One-off authoring tool for V2a: writes scripts/content/products/P01.json ... P25.json.
 * After the files exist they are the source of truth in git; edit them by hand if you like.
 * Re-running this script overwrites them.
 *
 * Rules: facts come only from catalogue.json (speeds from names, install days, contract months).
 * NO prices in any text (prices are rendered from the catalogue at runtime). No Airtel logos or
 * real Airtel specs beyond the catalogue. Hindi and Punjabi are pending human review
 * (docs/I18N_REVIEW.md).
 *
 * Run: npx.cmd tsx scripts/content/author-products.ts
 */
import fs from "node:fs";
import path from "node:path";
import catalogue from "../../src/server/data/catalogue.json";

type T3 = [string, string, string]; // [en, hi, pa]
const LANGS = ["en", "hi", "pa"] as const;
type Lang = (typeof LANGS)[number];
const l3 = (t: T3) => ({ en: t[0], hi: t[1], pa: t[2] });

// ---------- shared phrases ----------
const AND: T3 = ["and", "और", "ਅਤੇ"];
const SEGMENT: Record<string, T3> = {
  micro: ["small shops and service counters", "छोटी दुकानों और सर्विस काउंटर", "ਛੋਟੀਆਂ ਦੁਕਾਨਾਂ ਅਤੇ ਸਰਵਿਸ ਕਾਊਂਟਰ"],
  prof: ["clinics and professional offices", "क्लिनिक और प्रोफ़ेशनल दफ़्तर", "ਕਲੀਨਿਕ ਅਤੇ ਪ੍ਰੋਫ਼ੈਸ਼ਨਲ ਦਫ਼ਤਰ"],
  multi: ["businesses with several sites", "कई साइट वाले कारोबार", "ਕਈ ਸਾਈਟਾਂ ਵਾਲੇ ਕਾਰੋਬਾਰ"],
  mfg: ["small manufacturers", "छोटे निर्माता", "ਛੋਟੇ ਨਿਰਮਾਤਾ"],
};
const UNIT: Record<string, T3> = {
  "per site": ["per site", "प्रति साइट", "ਪ੍ਰਤੀ ਸਾਈਟ"],
  "per line": ["per line", "प्रति लाइन", "ਪ੍ਰਤੀ ਲਾਈਨ"],
  "per IP": ["per IP address", "प्रति IP पता", "ਪ੍ਰਤੀ IP ਪਤਾ"],
  "per channel": ["per channel", "प्रति चैनल", "ਪ੍ਰਤੀ ਚੈਨਲ"],
  "per number": ["per number", "प्रति नंबर", "ਪ੍ਰਤੀ ਨੰਬਰ"],
  "per pack": ["per pack", "प्रति पैक", "ਪ੍ਰਤੀ ਪੈਕ"],
  "per account": ["per account", "प्रति अकाउंट", "ਪ੍ਰਤੀ ਅਕਾਊਂਟ"],
  "per user": ["per user", "प्रति यूज़र", "ਪ੍ਰਤੀ ਯੂਜ਼ਰ"],
  "per counter": ["per counter", "प्रति काउंटर", "ਪ੍ਰਤੀ ਕਾਊਂਟਰ"],
  "per device": ["per device", "प्रति डिवाइस", "ਪ੍ਰਤੀ ਡਿਵਾਈਸ"],
  "per camera": ["per camera", "प्रति कैमरा", "ਪ੍ਰਤੀ ਕੈਮਰਾ"],
  "per vehicle": ["per vehicle", "प्रति वाहन", "ਪ੍ਰਤੀ ਵਾਹਨ"],
};
const CATEGORY: Record<string, T3> = {
  Connectivity: ["Connectivity", "कनेक्टिविटी", "ਕਨੈਕਟੀਵਿਟੀ"],
  Communication: ["Communication", "संचार", "ਸੰਚਾਰ"],
  "Cloud & Productivity": ["Cloud & Productivity", "क्लाउड और प्रोडक्टिविटी", "ਕਲਾਊਡ ਅਤੇ ਪ੍ਰੋਡਕਟਿਵਿਟੀ"],
  Security: ["Security", "सुरक्षा", "ਸੁਰੱਖਿਆ"],
  "IoT & Physical": ["IoT & Physical", "IoT और भौतिक", "IoT ਅਤੇ ਭੌਤਿਕ"],
};
const LBL: Record<string, T3> = {
  category: ["Category", "श्रेणी", "ਸ਼੍ਰੇਣੀ"],
  billedPer: ["Billed", "बिलिंग", "ਬਿਲਿੰਗ"],
  install: ["Typical install time", "आम इंस्टॉल समय", "ਆਮ ਇੰਸਟਾਲ ਸਮਾਂ"],
  contract: ["Minimum contract", "न्यूनतम अनुबंध", "ਘੱਟੋ-ਘੱਟ ਕਰਾਰ"],
  gstin: ["GSTIN required", "GSTIN ज़रूरी", "GSTIN ਲੋੜੀਂਦਾ"],
  speed: ["Speed", "स्पीड", "ਸਪੀਡ"],
  data: ["Data", "डेटा", "ਡੇਟਾ"],
  tech: ["Technology", "तकनीक", "ਤਕਨੀਕ"],
  support: ["Support", "सपोर्ट", "ਸਪੋਰਟ"],
  sla: ["Uptime promise (SLA)", "अपटाइम वादा (SLA)", "ਅਪਟਾਈਮ ਵਾਅਦਾ (SLA)"],
  staticIp: ["Static IP", "स्टैटिक IP", "ਸਟੈਟਿਕ IP"],
  setup: ["Setup", "सेटअप", "ਸੈੱਟਅਪ"],
  calls: ["Calls", "कॉल", "ਕਾਲਾਂ"],
  extras: ["Extras", "अतिरिक्त", "ਵਾਧੂ"],
  works: ["Works with", "इनके साथ चलता है", "ਇਹਨਾਂ ਨਾਲ ਚੱਲਦਾ ਹੈ"],
  features: ["Features", "सुविधाएँ", "ਸੁਵਿਧਾਵਾਂ"],
  volume: ["Volume", "मात्रा", "ਮਾਤਰਾ"],
  storage: ["Storage", "स्टोरेज", "ਸਟੋਰੇਜ"],
  includes: ["Includes", "शामिल", "ਸ਼ਾਮਲ"],
  devices: ["Covers", "इन्हें कवर करता है", "ਇਹਨਾਂ ਨੂੰ ਕਵਰ ਕਰਦਾ ਹੈ"],
  managedBy: ["Managed by", "प्रबंधन", "ਪ੍ਰਬੰਧਨ"],
  video: ["Video", "वीडियो", "ਵੀਡੀਓ"],
  recording: ["Recording", "रिकॉर्डिंग", "ਰਿਕਾਰਡਿੰਗ"],
  view: ["Viewing", "देखना", "ਵੇਖਣਾ"],
  measures: ["Measures", "क्या मापता है", "ਕੀ ਮਾਪਦਾ ਹੈ"],
  connects: ["Connects through", "कनेक्शन", "ਕਨੈਕਸ਼ਨ"],
  dashboard: ["Dashboard", "डैशबोर्ड", "ਡੈਸ਼ਬੋਰਡ"],
  payments: ["Payments", "भुगतान", "ਭੁਗਤਾਨ"],
};
const V = {
  unlimited: ["Unlimited", "अनलिमिटेड", "ਅਨਲਿਮਿਟਡ"] as T3,
  optional: ["Optional", "वैकल्पिक", "ਵਿਕਲਪਿਕ"] as T3,
  yes: ["Yes", "हाँ", "ਹਾਂ"] as T3,
  no: ["No", "नहीं", "ਨਹੀਂ"] as T3,
  fibre: ["Fibre", "फ़ाइबर", "ਫ਼ਾਈਬਰ"] as T3,
  priority: ["Priority support", "प्राथमिकता वाला सपोर्ट", "ਤਰਜੀਹੀ ਸਪੋਰਟ"] as T3,
  fwa: ["5G fixed wireless", "5G फ़िक्स्ड वायरलेस", "5G ਫ਼ਿਕਸਡ ਵਾਇਰਲੈੱਸ"] as T3,
  plug: ["Plug-and-play", "प्लग-एंड-प्ले", "ਪਲੱਗ-ਐਂਡ-ਪਲੇ"] as T3,
  dedicated: ["Dedicated 1:1", "समर्पित 1:1", "ਸਮਰਪਿਤ 1:1"] as T3,
  soc: ["Accel SOC", "Accel SOC", "Accel SOC"] as T3,
};

// ---------- slot-level copy ----------
interface Slot {
  kind: string;
  pitch: T3;
  good: T3;
  faqs: [T3, T3][]; // two slot-specific Q&A, each [question, answer] triples
  reviews: T3[]; // three slot-specific review texts
  queries: string[];
}
const faq = (q: T3, a: T3): [T3, T3] => [q, a];

const SLOTS: Record<string, Slot> = {
  broadband: {
    kind: "router",
    pitch: [
      "A business internet line that carries billing, UPI, cloud apps and video calls at the same time. A technician sets up the connection and the router at your site.",
      "एक बिज़नेस इंटरनेट लाइन जो बिलिंग, UPI, क्लाउड ऐप और वीडियो कॉल एक साथ संभालती है। तकनीशियन आपकी साइट पर कनेक्शन और राउटर सेट करता है।",
      "ਇੱਕ ਬਿਜ਼ਨਸ ਇੰਟਰਨੈੱਟ ਲਾਈਨ ਜੋ ਬਿਲਿੰਗ, UPI, ਕਲਾਊਡ ਐਪ ਅਤੇ ਵੀਡੀਓ ਕਾਲਾਂ ਇੱਕੋ ਸਮੇਂ ਸੰਭਾਲਦੀ ਹੈ। ਟੈਕਨੀਸ਼ੀਅਨ ਤੁਹਾਡੀ ਸਾਈਟ 'ਤੇ ਕਨੈਕਸ਼ਨ ਅਤੇ ਰਾਊਟਰ ਸੈੱਟ ਕਰਦਾ ਹੈ।",
    ],
    good: [
      "Choose the speed for your busiest hour, not your average hour. Count the people and devices online together. If you have only one link, a backup connection keeps work going when the line is down.",
      "स्पीड अपने सबसे व्यस्त घंटे के हिसाब से चुनें, औसत घंटे के हिसाब से नहीं। गिनें कि कितने लोग और डिवाइस एक साथ ऑनलाइन होते हैं। अगर एक ही लिंक है, तो बैकअप कनेक्शन लाइन बंद होने पर काम चलाए रखता है।",
      "ਸਪੀਡ ਆਪਣੇ ਸਭ ਤੋਂ ਰੁਝੇਵੇਂ ਵਾਲੇ ਘੰਟੇ ਮੁਤਾਬਕ ਚੁਣੋ, ਔਸਤ ਘੰਟੇ ਮੁਤਾਬਕ ਨਹੀਂ। ਗਿਣੋ ਕਿ ਕਿੰਨੇ ਲੋਕ ਅਤੇ ਡਿਵਾਈਸ ਇਕੱਠੇ ਆਨਲਾਈਨ ਹੁੰਦੇ ਹਨ। ਜੇ ਇੱਕੋ ਲਿੰਕ ਹੈ, ਤਾਂ ਬੈਕਅੱਪ ਕਨੈਕਸ਼ਨ ਲਾਈਨ ਬੰਦ ਹੋਣ 'ਤੇ ਕੰਮ ਚਲਾਈ ਰੱਖਦਾ ਹੈ।",
    ],
    faqs: [
      faq(
        ["How do I choose the right speed?", "सही स्पीड कैसे चुनूँ?", "ਸਹੀ ਸਪੀਡ ਕਿਵੇਂ ਚੁਣਾਂ?"],
        [
          "Count the staff and devices that are online at the same time, and think about video calls and cloud billing. If you are unsure, ask Sathi. The final choice is always yours.",
          "गिनें कि एक साथ कितना स्टाफ और कितने डिवाइस ऑनलाइन रहते हैं, और वीडियो कॉल व क्लाउड बिलिंग के बारे में सोचें। अनिश्चित हों तो साथी से पूछें। अंतिम फ़ैसला हमेशा आपका है।",
          "ਗਿਣੋ ਕਿ ਇੱਕੋ ਸਮੇਂ ਕਿੰਨਾ ਸਟਾਫ਼ ਅਤੇ ਕਿੰਨੇ ਡਿਵਾਈਸ ਆਨਲਾਈਨ ਰਹਿੰਦੇ ਹਨ, ਅਤੇ ਵੀਡੀਓ ਕਾਲਾਂ ਤੇ ਕਲਾਊਡ ਬਿਲਿੰਗ ਬਾਰੇ ਸੋਚੋ। ਪੱਕਾ ਨਾ ਹੋਵੇ ਤਾਂ ਸਾਥੀ ਨੂੰ ਪੁੱਛੋ। ਅੰਤਿਮ ਫ਼ੈਸਲਾ ਹਮੇਸ਼ਾ ਤੁਹਾਡਾ ਹੈ।",
        ]
      ),
      faq(
        ["What if my main line goes down?", "अगर मेरी मुख्य लाइन बंद हो जाए तो?", "ਜੇ ਮੇਰੀ ਮੁੱਖ ਲਾਈਨ ਬੰਦ ਹੋ ਜਾਵੇ ਤਾਂ?"],
        [
          "A backup failover connection can take over automatically. You can add one to your bundle from the catalogue.",
          "बैकअप फ़ेलओवर कनेक्शन अपने आप चालू हो सकता है। आप उसे कैटलॉग से अपने बंडल में जोड़ सकते हैं।",
          "ਬੈਕਅੱਪ ਫ਼ੇਲਓਵਰ ਕਨੈਕਸ਼ਨ ਆਪਣੇ ਆਪ ਚਾਲੂ ਹੋ ਸਕਦਾ ਹੈ। ਤੁਸੀਂ ਉਸਨੂੰ ਕੈਟਾਲਾਗ ਵਿੱਚੋਂ ਆਪਣੇ ਬੰਡਲ ਵਿੱਚ ਜੋੜ ਸਕਦੇ ਹੋ।",
        ]
      ),
    ],
    reviews: [
      ["Video calls and billing run together without trouble.", "वीडियो कॉल और बिलिंग साथ-साथ बिना दिक्कत चलते हैं।", "ਵੀਡੀਓ ਕਾਲਾਂ ਅਤੇ ਬਿਲਿੰਗ ਇਕੱਠੇ ਬਿਨਾਂ ਮੁਸ਼ਕਲ ਚੱਲਦੇ ਹਨ।"],
      ["The technician set up the router and tested every device.", "तकनीशियन ने राउटर लगाया और हर डिवाइस जाँचा।", "ਟੈਕਨੀਸ਼ੀਅਨ ਨੇ ਰਾਊਟਰ ਲਾਇਆ ਅਤੇ ਹਰ ਡਿਵਾਈਸ ਜਾਂਚਿਆ।"],
      ["Our card machine and cloud billing stopped timing out.", "हमारी कार्ड मशीन और क्लाउड बिलिंग अब अटकती नहीं।", "ਸਾਡੀ ਕਾਰਡ ਮਸ਼ੀਨ ਅਤੇ ਕਲਾਊਡ ਬਿਲਿੰਗ ਹੁਣ ਨਹੀਂ ਅਟਕਦੀ।"],
    ],
    queries: ["wifi router", "fibre optic cable", "office wifi"],
  },
  mobile: {
    kind: "sim",
    pitch: [
      "A business mobile line for you and your staff, with calls and data under one business account. One bill covers every line, so personal and business spending stay apart.",
      "आपके और आपके स्टाफ़ के लिए बिज़नेस मोबाइल लाइन, जिसमें कॉल और डेटा एक बिज़नेस अकाउंट के तहत हैं। एक बिल में सभी लाइनें आती हैं, इसलिए निजी और कारोबारी खर्च अलग रहते हैं।",
      "ਤੁਹਾਡੇ ਅਤੇ ਤੁਹਾਡੇ ਸਟਾਫ਼ ਲਈ ਬਿਜ਼ਨਸ ਮੋਬਾਈਲ ਲਾਈਨ, ਜਿਸ ਵਿੱਚ ਕਾਲਾਂ ਅਤੇ ਡੇਟਾ ਇੱਕ ਬਿਜ਼ਨਸ ਅਕਾਊਂਟ ਹੇਠ ਹਨ। ਇੱਕ ਬਿੱਲ ਵਿੱਚ ਸਾਰੀਆਂ ਲਾਈਨਾਂ ਆਉਂਦੀਆਂ ਹਨ, ਇਸ ਲਈ ਨਿੱਜੀ ਅਤੇ ਕਾਰੋਬਾਰੀ ਖ਼ਰਚ ਵੱਖਰੇ ਰਹਿੰਦੇ ਹਨ।",
    ],
    good: [
      "Add one line for each person who talks to customers. Lines can be added or removed as your team changes, and your quote shows every line separately.",
      "हर उस व्यक्ति के लिए एक लाइन जोड़ें जो ग्राहकों से बात करता है। टीम बदलने पर लाइनें जोड़ी या हटाई जा सकती हैं, और आपका कोट हर लाइन अलग दिखाता है।",
      "ਹਰ ਉਸ ਵਿਅਕਤੀ ਲਈ ਇੱਕ ਲਾਈਨ ਜੋੜੋ ਜੋ ਗਾਹਕਾਂ ਨਾਲ ਗੱਲ ਕਰਦਾ ਹੈ। ਟੀਮ ਬਦਲਣ 'ਤੇ ਲਾਈਨਾਂ ਜੋੜੀਆਂ ਜਾਂ ਹਟਾਈਆਂ ਜਾ ਸਕਦੀਆਂ ਹਨ, ਅਤੇ ਤੁਹਾਡਾ ਕੋਟ ਹਰ ਲਾਈਨ ਵੱਖਰੀ ਦਿਖਾਉਂਦਾ ਹੈ।",
    ],
    faqs: [
      faq(
        ["Can I add more lines later?", "क्या मैं बाद में और लाइनें जोड़ सकता हूँ?", "ਕੀ ਮੈਂ ਬਾਅਦ ਵਿੱਚ ਹੋਰ ਲਾਈਨਾਂ ਜੋੜ ਸਕਦਾ ਹਾਂ?"],
        [
          "Yes. Change the bundle and your quote is re-checked. Every line is listed separately.",
          "हाँ। बंडल बदलें और आपका कोट दोबारा जाँचा जाता है। हर लाइन अलग लिखी होती है।",
          "ਹਾਂ। ਬੰਡਲ ਬਦਲੋ ਅਤੇ ਤੁਹਾਡਾ ਕੋਟ ਦੁਬਾਰਾ ਜਾਂਚਿਆ ਜਾਂਦਾ ਹੈ। ਹਰ ਲਾਈਨ ਵੱਖਰੀ ਲਿਖੀ ਹੁੰਦੀ ਹੈ।",
        ]
      ),
      faq(
        ["Is this a personal plan?", "क्या यह निजी प्लान है?", "ਕੀ ਇਹ ਨਿੱਜੀ ਪਲਾਨ ਹੈ?"],
        [
          "No. These are business lines, billed to your business.",
          "नहीं। ये बिज़नेस लाइनें हैं, जिनका बिल आपके कारोबार के नाम पर बनता है।",
          "ਨਹੀਂ। ਇਹ ਬਿਜ਼ਨਸ ਲਾਈਨਾਂ ਹਨ, ਜਿਨ੍ਹਾਂ ਦਾ ਬਿੱਲ ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਦੇ ਨਾਂ 'ਤੇ ਬਣਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["One bill for all our staff lines. Much easier to track.", "स्टाफ़ की सभी लाइनों का एक बिल। हिसाब रखना बहुत आसान हो गया।", "ਸਟਾਫ਼ ਦੀਆਂ ਸਾਰੀਆਂ ਲਾਈਨਾਂ ਦਾ ਇੱਕ ਬਿੱਲ। ਹਿਸਾਬ ਰੱਖਣਾ ਬਹੁਤ ਸੌਖਾ ਹੋ ਗਿਆ।"],
      ["Calls are clear and the SIM was active the same day.", "कॉल साफ़ आती हैं और SIM उसी दिन चालू हो गई।", "ਕਾਲਾਂ ਸਾਫ਼ ਆਉਂਦੀਆਂ ਹਨ ਅਤੇ SIM ਉਸੇ ਦਿਨ ਚਾਲੂ ਹੋ ਗਈ।"],
      ["Good for our delivery staff who are always on the road.", "हमारे डिलीवरी स्टाफ़ के लिए अच्छा है, जो हमेशा सड़क पर रहते हैं।", "ਸਾਡੇ ਡਿਲੀਵਰੀ ਸਟਾਫ਼ ਲਈ ਵਧੀਆ ਹੈ, ਜੋ ਹਮੇਸ਼ਾ ਸੜਕ 'ਤੇ ਰਹਿੰਦੇ ਹਨ।"],
    ],
    queries: ["sim card", "smartphone mobile network", "mobile phone signal tower"],
  },
  failover: {
    kind: "router",
    pitch: [
      "A router with a data SIM that switches on by itself when your main internet link goes down. Billing and card machines keep working while the main line is repaired.",
      "डेटा SIM वाला राउटर, जो आपकी मुख्य इंटरनेट लाइन बंद होने पर अपने आप चालू हो जाता है। मुख्य लाइन ठीक होने तक बिलिंग और कार्ड मशीनें चलती रहती हैं।",
      "ਡੇਟਾ SIM ਵਾਲਾ ਰਾਊਟਰ, ਜੋ ਤੁਹਾਡੀ ਮੁੱਖ ਇੰਟਰਨੈੱਟ ਲਾਈਨ ਬੰਦ ਹੋਣ 'ਤੇ ਆਪਣੇ ਆਪ ਚਾਲੂ ਹੋ ਜਾਂਦਾ ਹੈ। ਮੁੱਖ ਲਾਈਨ ਠੀਕ ਹੋਣ ਤੱਕ ਬਿਲਿੰਗ ਅਤੇ ਕਾਰਡ ਮਸ਼ੀਨਾਂ ਚੱਲਦੀਆਂ ਰਹਿੰਦੀਆਂ ਹਨ।",
    ],
    good: [
      "It works best as a second link next to your main broadband, not instead of it. Keep it plugged in and powered so it is ready on the day you need it.",
      "यह आपके मुख्य ब्रॉडबैंड के साथ दूसरे लिंक के रूप में सबसे अच्छा काम करता है, उसके बदले में नहीं। इसे प्लग और चालू रखें, ताकि ज़रूरत वाले दिन यह तैयार रहे।",
      "ਇਹ ਤੁਹਾਡੇ ਮੁੱਖ ਬ੍ਰਾਡਬੈਂਡ ਦੇ ਨਾਲ ਦੂਜੇ ਲਿੰਕ ਵਜੋਂ ਸਭ ਤੋਂ ਵਧੀਆ ਕੰਮ ਕਰਦਾ ਹੈ, ਉਸਦੀ ਥਾਂ ਨਹੀਂ। ਇਸਨੂੰ ਪਲੱਗ ਅਤੇ ਚਾਲੂ ਰੱਖੋ, ਤਾਂ ਜੋ ਲੋੜ ਵਾਲੇ ਦਿਨ ਇਹ ਤਿਆਰ ਰਹੇ।",
    ],
    faqs: [
      faq(
        ["Does it switch on automatically?", "क्या यह अपने आप चालू होता है?", "ਕੀ ਇਹ ਆਪਣੇ ਆਪ ਚਾਲੂ ਹੁੰਦਾ ਹੈ?"],
        [
          "Yes. It takes over when the main link is down and hands back when the main link returns.",
          "हाँ। मुख्य लिंक बंद होने पर यह संभाल लेता है और मुख्य लिंक लौटने पर वापस सौंप देता है।",
          "ਹਾਂ। ਮੁੱਖ ਲਿੰਕ ਬੰਦ ਹੋਣ 'ਤੇ ਇਹ ਸੰਭਾਲ ਲੈਂਦਾ ਹੈ ਅਤੇ ਮੁੱਖ ਲਿੰਕ ਮੁੜਨ 'ਤੇ ਵਾਪਸ ਸੌਂਪ ਦਿੰਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["Can it replace my main broadband?", "क्या यह मेरे मुख्य ब्रॉडबैंड की जगह ले सकता है?", "ਕੀ ਇਹ ਮੇਰੇ ਮੁੱਖ ਬ੍ਰਾਡਬੈਂਡ ਦੀ ਥਾਂ ਲੈ ਸਕਦਾ ਹੈ?"],
        [
          "It is meant as a backup. For daily use, choose a main broadband plan.",
          "यह बैकअप के लिए बना है। रोज़ के इस्तेमाल के लिए मुख्य ब्रॉडबैंड प्लान चुनें।",
          "ਇਹ ਬੈਕਅੱਪ ਲਈ ਬਣਿਆ ਹੈ। ਰੋਜ਼ ਦੀ ਵਰਤੋਂ ਲਈ ਮੁੱਖ ਬ੍ਰਾਡਬੈਂਡ ਪਲਾਨ ਚੁਣੋ।",
        ]
      ),
    ],
    reviews: [
      ["When the main line failed, billing carried on without us noticing.", "मुख्य लाइन बंद हुई तो भी बिलिंग बिना पता चले चलती रही।", "ਮੁੱਖ ਲਾਈਨ ਬੰਦ ਹੋਈ ਤਾਂ ਵੀ ਬਿਲਿੰਗ ਬਿਨਾਂ ਪਤਾ ਲੱਗੇ ਚੱਲਦੀ ਰਹੀ।"],
      ["Small box, simple setup. Peace of mind on busy days.", "छोटा डिब्बा, आसान सेटअप। व्यस्त दिनों में निश्चिंतता।", "ਛੋਟਾ ਡੱਬਾ, ਸੌਖਾ ਸੈੱਟਅਪ। ਰੁਝੇਵੇਂ ਵਾਲੇ ਦਿਨਾਂ ਵਿੱਚ ਤਸੱਲੀ।"],
      ["Worth having for a shop that cannot stop billing.", "ऐसी दुकान के लिए ज़रूरी है जो बिलिंग रोक नहीं सकती।", "ਅਜਿਹੀ ਦੁਕਾਨ ਲਈ ਜ਼ਰੂਰੀ ਹੈ ਜੋ ਬਿਲਿੰਗ ਰੋਕ ਨਹੀਂ ਸਕਦੀ।"],
    ],
    queries: ["4g router sim", "backup internet router", "wireless modem"],
  },
  sdwan: {
    kind: "cloud",
    pitch: [
      "One central place to manage the internet links at all your sites. Important apps such as billing and video calls get priority, so they stay smooth when links are busy.",
      "आपकी सभी साइटों के इंटरनेट लिंक एक ही जगह से संभालने की सुविधा। बिलिंग और वीडियो कॉल जैसे ज़रूरी ऐप को प्राथमिकता मिलती है, इसलिए लिंक व्यस्त होने पर भी वे सुचारु रहते हैं।",
      "ਤੁਹਾਡੀਆਂ ਸਾਰੀਆਂ ਸਾਈਟਾਂ ਦੇ ਇੰਟਰਨੈੱਟ ਲਿੰਕ ਇੱਕੋ ਥਾਂ ਤੋਂ ਸੰਭਾਲਣ ਦੀ ਸੁਵਿਧਾ। ਬਿਲਿੰਗ ਅਤੇ ਵੀਡੀਓ ਕਾਲ ਵਰਗੇ ਜ਼ਰੂਰੀ ਐਪਾਂ ਨੂੰ ਤਰਜੀਹ ਮਿਲਦੀ ਹੈ, ਇਸ ਲਈ ਲਿੰਕ ਰੁਝੇਵੇਂ ਵਾਲੇ ਹੋਣ 'ਤੇ ਵੀ ਉਹ ਸੁਚਾਰੂ ਰਹਿੰਦੇ ਹਨ।",
    ],
    good: [
      "It makes sense when several sites must work together. For a single shop, a good broadband line with a backup is usually enough.",
      "यह तब सही बैठता है जब कई साइटों को साथ मिलकर काम करना हो। एक अकेली दुकान के लिए आम तौर पर अच्छी ब्रॉडबैंड लाइन और बैकअप काफ़ी होता है।",
      "ਇਹ ਉਦੋਂ ਠੀਕ ਬੈਠਦਾ ਹੈ ਜਦੋਂ ਕਈ ਸਾਈਟਾਂ ਨੂੰ ਮਿਲ ਕੇ ਕੰਮ ਕਰਨਾ ਹੋਵੇ। ਇੱਕ ਇਕੱਲੀ ਦੁਕਾਨ ਲਈ ਆਮ ਤੌਰ 'ਤੇ ਚੰਗੀ ਬ੍ਰਾਡਬੈਂਡ ਲਾਈਨ ਅਤੇ ਬੈਕਅੱਪ ਕਾਫ਼ੀ ਹੁੰਦਾ ਹੈ।",
    ],
    faqs: [
      faq(
        ["How many sites do I need?", "मुझे कितनी साइटें चाहिए?", "ਮੈਨੂੰ ਕਿੰਨੀਆਂ ਸਾਈਟਾਂ ਚਾਹੀਦੀਆਂ ਹਨ?"],
        [
          "It is designed for businesses with more than one site. The eligibility check shows the exact condition for your business.",
          "यह एक से ज़्यादा साइट वाले कारोबारों के लिए बना है। पात्रता जाँच आपके कारोबार के लिए सटीक शर्त दिखाती है।",
          "ਇਹ ਇੱਕ ਤੋਂ ਵੱਧ ਸਾਈਟਾਂ ਵਾਲੇ ਕਾਰੋਬਾਰਾਂ ਲਈ ਬਣਿਆ ਹੈ। ਯੋਗਤਾ ਜਾਂਚ ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਲਈ ਸਹੀ ਸ਼ਰਤ ਦਿਖਾਉਂਦੀ ਹੈ।",
        ]
      ),
      faq(
        ["Does it replace my broadband?", "क्या यह मेरे ब्रॉडबैंड की जगह लेता है?", "ਕੀ ਇਹ ਮੇਰੇ ਬ੍ਰਾਡਬੈਂਡ ਦੀ ਥਾਂ ਲੈਂਦਾ ਹੈ?"],
        [
          "No. It manages the links you already have across your sites.",
          "नहीं। यह आपकी साइटों पर पहले से मौजूद लिंकों को संभालता है।",
          "ਨਹੀਂ। ਇਹ ਤੁਹਾਡੀਆਂ ਸਾਈਟਾਂ 'ਤੇ ਪਹਿਲਾਂ ਤੋਂ ਮੌਜੂਦ ਲਿੰਕਾਂ ਨੂੰ ਸੰਭਾਲਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["All our outlets are now managed from one screen.", "हमारे सभी आउटलेट अब एक ही स्क्रीन से संभलते हैं।", "ਸਾਡੇ ਸਾਰੇ ਆਊਟਲੈੱਟ ਹੁਣ ਇੱਕੋ ਸਕ੍ਰੀਨ ਤੋਂ ਸੰਭਲਦੇ ਹਨ।"],
      ["Billing traffic gets priority. Staff noticed the difference.", "बिलिंग ट्रैफ़िक को प्राथमिकता मिलती है। स्टाफ़ ने फ़र्क महसूस किया।", "ਬਿਲਿੰਗ ਟ੍ਰੈਫ਼ਿਕ ਨੂੰ ਤਰਜੀਹ ਮਿਲਦੀ ਹੈ। ਸਟਾਫ਼ ਨੇ ਫ਼ਰਕ ਮਹਿਸੂਸ ਕੀਤਾ।"],
      ["Setup took longer, but fixing problems is now easier.", "सेटअप में समय लगा, पर अब दिक्कतें ठीक करना आसान है।", "ਸੈੱਟਅਪ ਵਿੱਚ ਸਮਾਂ ਲੱਗਿਆ, ਪਰ ਹੁਣ ਮੁਸ਼ਕਲਾਂ ਠੀਕ ਕਰਨਾ ਸੌਖਾ ਹੈ।"],
    ],
    queries: ["network server rack", "network cables switch", "data center network"],
  },
  static_ip: {
    kind: "cloud",
    pitch: [
      "A fixed public address for your site, so cameras, servers or remote-access tools can always be reached at the same place. It stays the same even when the router restarts.",
      "आपकी साइट के लिए एक स्थायी सार्वजनिक पता, ताकि कैमरे, सर्वर या रिमोट-एक्सेस टूल हमेशा एक ही जगह मिलें। राउटर दोबारा चालू होने पर भी यह नहीं बदलता।",
      "ਤੁਹਾਡੀ ਸਾਈਟ ਲਈ ਇੱਕ ਸਥਾਈ ਜਨਤਕ ਪਤਾ, ਤਾਂ ਜੋ ਕੈਮਰੇ, ਸਰਵਰ ਜਾਂ ਰਿਮੋਟ-ਐਕਸੈਸ ਟੂਲ ਹਮੇਸ਼ਾ ਇੱਕੋ ਥਾਂ ਮਿਲਣ। ਰਾਊਟਰ ਮੁੜ ਚਾਲੂ ਹੋਣ 'ਤੇ ਵੀ ਇਹ ਨਹੀਂ ਬਦਲਦਾ।",
    ],
    good: [
      "Use it only if something must be reached from outside, such as CCTV viewing or a small server. Keep strong passwords on every device behind it.",
      "इसे तभी लें जब किसी चीज़ तक बाहर से पहुँचना ज़रूरी हो, जैसे CCTV देखना या छोटा सर्वर। इसके पीछे के हर डिवाइस पर मज़बूत पासवर्ड रखें।",
      "ਇਸਨੂੰ ਤਾਂ ਹੀ ਲਓ ਜਦੋਂ ਕਿਸੇ ਚੀਜ਼ ਤੱਕ ਬਾਹਰੋਂ ਪਹੁੰਚਣਾ ਜ਼ਰੂਰੀ ਹੋਵੇ, ਜਿਵੇਂ CCTV ਵੇਖਣਾ ਜਾਂ ਛੋਟਾ ਸਰਵਰ। ਇਸਦੇ ਪਿੱਛੇ ਦੇ ਹਰ ਡਿਵਾਈਸ 'ਤੇ ਮਜ਼ਬੂਤ ਪਾਸਵਰਡ ਰੱਖੋ।",
    ],
    faqs: [
      faq(
        ["Do I need a static IP for CCTV?", "क्या CCTV के लिए स्टैटिक IP चाहिए?", "ਕੀ CCTV ਲਈ ਸਟੈਟਿਕ IP ਚਾਹੀਦਾ ਹੈ?"],
        [
          "Only if you want to reach cameras directly from outside. Cloud CCTV from the catalogue is viewed through its mobile app.",
          "सिर्फ़ तब, जब आप कैमरों तक बाहर से सीधे पहुँचना चाहें। कैटलॉग का क्लाउड CCTV उसके मोबाइल ऐप से देखा जाता है।",
          "ਸਿਰਫ਼ ਉਦੋਂ, ਜਦੋਂ ਤੁਸੀਂ ਕੈਮਰਿਆਂ ਤੱਕ ਬਾਹਰੋਂ ਸਿੱਧਾ ਪਹੁੰਚਣਾ ਚਾਹੋ। ਕੈਟਾਲਾਗ ਦਾ ਕਲਾਊਡ CCTV ਉਸਦੀ ਮੋਬਾਈਲ ਐਪ ਰਾਹੀਂ ਵੇਖਿਆ ਜਾਂਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["Is it a separate internet connection?", "क्या यह अलग इंटरनेट कनेक्शन है?", "ਕੀ ਇਹ ਵੱਖਰਾ ਇੰਟਰਨੈੱਟ ਕਨੈਕਸ਼ਨ ਹੈ?"],
        [
          "No. It is added to a broadband or leased line you already have.",
          "नहीं। यह आपकी मौजूदा ब्रॉडबैंड या लीज़्ड लाइन में जोड़ा जाता है।",
          "ਨਹੀਂ। ਇਹ ਤੁਹਾਡੀ ਮੌਜੂਦਾ ਬ੍ਰਾਡਬੈਂਡ ਜਾਂ ਲੀਜ਼ਡ ਲਾਈਨ ਵਿੱਚ ਜੋੜਿਆ ਜਾਂਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["I can now check my shop cameras from home at any time.", "अब मैं घर से कभी भी दुकान के कैमरे देख सकता हूँ।", "ਹੁਣ ਮੈਂ ਘਰੋਂ ਕਦੇ ਵੀ ਦੁਕਾਨ ਦੇ ਕੈਮਰੇ ਵੇਖ ਸਕਦਾ ਹਾਂ।"],
      ["Setup was quick. The address has not changed since.", "सेटअप जल्दी हुआ। तब से पता बदला नहीं है।", "ਸੈੱਟਅਪ ਜਲਦੀ ਹੋਇਆ। ਉਦੋਂ ਤੋਂ ਪਤਾ ਬਦਲਿਆ ਨਹੀਂ।"],
      ["Useful for our office server. Simple and stable.", "हमारे दफ़्तर के सर्वर के लिए काम का है। सरल और स्थिर।", "ਸਾਡੇ ਦਫ਼ਤਰ ਦੇ ਸਰਵਰ ਲਈ ਕੰਮ ਦਾ ਹੈ। ਸਰਲ ਅਤੇ ਸਥਿਰ।"],
    ],
    queries: ["server rack network", "ethernet cable port", "cloud server"],
  },
  telephony: {
    kind: "phone",
    pitch: [
      "Business phone lines over the internet, with an automatic menu that greets callers and sends them to the right person. Calls can be recorded, so you can check what was agreed.",
      "इंटरनेट पर चलने वाली बिज़नेस फ़ोन लाइनें, जिनमें ऑटोमैटिक मेन्यू कॉल करने वालों का स्वागत करके उन्हें सही व्यक्ति तक पहुँचाता है। कॉल रिकॉर्ड हो सकती हैं, ताकि आप जाँच सकें कि क्या तय हुआ था।",
      "ਇੰਟਰਨੈੱਟ 'ਤੇ ਚੱਲਣ ਵਾਲੀਆਂ ਬਿਜ਼ਨਸ ਫ਼ੋਨ ਲਾਈਨਾਂ, ਜਿਨ੍ਹਾਂ ਵਿੱਚ ਆਟੋਮੈਟਿਕ ਮੀਨੂ ਕਾਲ ਕਰਨ ਵਾਲਿਆਂ ਦਾ ਸਵਾਗਤ ਕਰਕੇ ਉਨ੍ਹਾਂ ਨੂੰ ਸਹੀ ਵਿਅਕਤੀ ਤੱਕ ਪਹੁੰਚਾਉਂਦਾ ਹੈ। ਕਾਲਾਂ ਰਿਕਾਰਡ ਹੋ ਸਕਦੀਆਂ ਹਨ, ਤਾਂ ਜੋ ਤੁਸੀਂ ਜਾਂਚ ਸਕੋ ਕਿ ਕੀ ਤੈਅ ਹੋਇਆ ਸੀ।",
    ],
    good: [
      "Tell your staff and customers when calls are recorded. Because calls travel over the internet, a steady broadband connection keeps the voice clear.",
      "अपने स्टाफ़ और ग्राहकों को बताएँ कि कॉल कब रिकॉर्ड होती हैं। कॉल इंटरनेट से जाती हैं, इसलिए स्थिर ब्रॉडबैंड कनेक्शन आवाज़ को साफ़ रखता है।",
      "ਆਪਣੇ ਸਟਾਫ਼ ਅਤੇ ਗਾਹਕਾਂ ਨੂੰ ਦੱਸੋ ਕਿ ਕਾਲਾਂ ਕਦੋਂ ਰਿਕਾਰਡ ਹੁੰਦੀਆਂ ਹਨ। ਕਾਲਾਂ ਇੰਟਰਨੈੱਟ ਰਾਹੀਂ ਜਾਂਦੀਆਂ ਹਨ, ਇਸ ਲਈ ਸਥਿਰ ਬ੍ਰਾਡਬੈਂਡ ਕਨੈਕਸ਼ਨ ਆਵਾਜ਼ ਨੂੰ ਸਾਫ਼ ਰੱਖਦਾ ਹੈ।",
    ],
    faqs: [
      faq(
        ["What is IVR?", "IVR क्या है?", "IVR ਕੀ ਹੈ?"],
        [
          "It is the automatic menu callers hear, such as \"press 1 for sales\". It sends each caller to the right person.",
          "यह वह ऑटोमैटिक मेन्यू है जो कॉल करने वाले सुनते हैं, जैसे \"सेल्स के लिए 1 दबाएँ\"। यह हर कॉल को सही व्यक्ति तक पहुँचाता है।",
          "ਇਹ ਉਹ ਆਟੋਮੈਟਿਕ ਮੀਨੂ ਹੈ ਜੋ ਕਾਲ ਕਰਨ ਵਾਲੇ ਸੁਣਦੇ ਹਨ, ਜਿਵੇਂ \"ਸੇਲਜ਼ ਲਈ 1 ਦਬਾਓ\"। ਇਹ ਹਰ ਕਾਲ ਨੂੰ ਸਹੀ ਵਿਅਕਤੀ ਤੱਕ ਪਹੁੰਚਾਉਂਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["Are my calls recorded?", "क्या मेरी कॉल रिकॉर्ड होती हैं?", "ਕੀ ਮੇਰੀਆਂ ਕਾਲਾਂ ਰਿਕਾਰਡ ਹੁੰਦੀਆਂ ਹਨ?"],
        [
          "Call recording is a feature of this product. You decide how to use it, and you should tell callers.",
          "कॉल रिकॉर्डिंग इस प्रोडक्ट की एक सुविधा है। उसका उपयोग कैसे करना है, यह आप तय करते हैं, और कॉल करने वालों को बताना चाहिए।",
          "ਕਾਲ ਰਿਕਾਰਡਿੰਗ ਇਸ ਪ੍ਰੋਡਕਟ ਦੀ ਇੱਕ ਸੁਵਿਧਾ ਹੈ। ਇਸਦੀ ਵਰਤੋਂ ਕਿਵੇਂ ਕਰਨੀ ਹੈ, ਇਹ ਤੁਸੀਂ ਤੈਅ ਕਰਦੇ ਹੋ, ਅਤੇ ਕਾਲ ਕਰਨ ਵਾਲਿਆਂ ਨੂੰ ਦੱਸਣਾ ਚਾਹੀਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["The menu sends customers to the right person. Fewer missed calls.", "मेन्यू ग्राहकों को सही व्यक्ति तक भेजता है। मिस्ड कॉल कम हुईं।", "ਮੀਨੂ ਗਾਹਕਾਂ ਨੂੰ ਸਹੀ ਵਿਅਕਤੀ ਕੋਲ ਭੇਜਦਾ ਹੈ। ਮਿਸਡ ਕਾਲਾਂ ਘਟੀਆਂ।"],
      ["Call recordings helped us settle a disagreement quickly.", "कॉल रिकॉर्डिंग से हमने एक विवाद जल्दी सुलझा लिया।", "ਕਾਲ ਰਿਕਾਰਡਿੰਗ ਨਾਲ ਅਸੀਂ ਇੱਕ ਵਿਵਾਦ ਜਲਦੀ ਸੁਲਝਾ ਲਿਆ।"],
      ["Voice quality depends on the broadband, so keep that stable.", "आवाज़ की गुणवत्ता ब्रॉडबैंड पर निर्भर है, इसलिए उसे स्थिर रखें।", "ਆਵਾਜ਼ ਦੀ ਗੁਣਵੱਤਾ ਬ੍ਰਾਡਬੈਂਡ 'ਤੇ ਨਿਰਭਰ ਹੈ, ਇਸ ਲਈ ਉਸਨੂੰ ਸਥਿਰ ਰੱਖੋ।"],
    ],
    queries: ["office telephone", "call center headset", "desk phone"],
  },
  tollfree: {
    kind: "phone",
    pitch: [
      "A 1800 number that customers can call without paying for the call. It can ring on your mobile or on your cloud telephony line, so you never have to give out a personal number.",
      "1800 नंबर, जिस पर कॉल करने के लिए ग्राहकों को शुल्क नहीं देना पड़ता। यह आपके मोबाइल या क्लाउड टेलीफ़ोनी लाइन पर बज सकता है, इसलिए आपको निजी नंबर देना नहीं पड़ता।",
      "1800 ਨੰਬਰ, ਜਿਸ 'ਤੇ ਕਾਲ ਕਰਨ ਲਈ ਗਾਹਕਾਂ ਨੂੰ ਪੈਸੇ ਨਹੀਂ ਦੇਣੇ ਪੈਂਦੇ। ਇਹ ਤੁਹਾਡੇ ਮੋਬਾਈਲ ਜਾਂ ਕਲਾਊਡ ਟੈਲੀਫ਼ੋਨੀ ਲਾਈਨ 'ਤੇ ਵੱਜ ਸਕਦਾ ਹੈ, ਇਸ ਲਈ ਤੁਹਾਨੂੰ ਨਿੱਜੀ ਨੰਬਰ ਨਹੀਂ ਦੇਣਾ ਪੈਂਦਾ।",
    ],
    good: [
      "A toll-free number builds trust with new customers. Decide in advance who answers, so calls in busy hours are not missed.",
      "टोल-फ़्री नंबर नए ग्राहकों में भरोसा बढ़ाता है। पहले से तय कर लें कि कौन उठाएगा, ताकि व्यस्त समय की कॉल छूटें नहीं।",
      "ਟੋਲ-ਫ਼ਰੀ ਨੰਬਰ ਨਵੇਂ ਗਾਹਕਾਂ ਵਿੱਚ ਭਰੋਸਾ ਵਧਾਉਂਦਾ ਹੈ। ਪਹਿਲਾਂ ਤੋਂ ਤੈਅ ਕਰ ਲਓ ਕਿ ਕੌਣ ਚੁੱਕੇਗਾ, ਤਾਂ ਜੋ ਰੁਝੇਵੇਂ ਦੇ ਸਮੇਂ ਦੀਆਂ ਕਾਲਾਂ ਨਾ ਖੁੰਝਣ।",
    ],
    faqs: [
      faq(
        ["Where do the calls ring?", "कॉल कहाँ बजती हैं?", "ਕਾਲਾਂ ਕਿੱਥੇ ਵੱਜਦੀਆਂ ਹਨ?"],
        [
          "On your mobile or on cloud telephony, as you choose.",
          "आपके चुनाव के अनुसार, आपके मोबाइल पर या क्लाउड टेलीफ़ोनी पर।",
          "ਤੁਹਾਡੀ ਚੋਣ ਮੁਤਾਬਕ, ਤੁਹਾਡੇ ਮੋਬਾਈਲ 'ਤੇ ਜਾਂ ਕਲਾਊਡ ਟੈਲੀਫ਼ੋਨੀ 'ਤੇ।",
        ]
      ),
      faq(
        ["Is the call free for the caller?", "क्या कॉल करने वाले के लिए कॉल मुफ़्त है?", "ਕੀ ਕਾਲ ਕਰਨ ਵਾਲੇ ਲਈ ਕਾਲ ਮੁਫ਼ਤ ਹੈ?"],
        [
          "Yes. The caller does not pay for the call.",
          "हाँ। कॉल करने वाले को कॉल का शुल्क नहीं देना पड़ता।",
          "ਹਾਂ। ਕਾਲ ਕਰਨ ਵਾਲੇ ਨੂੰ ਕਾਲ ਦਾ ਖ਼ਰਚਾ ਨਹੀਂ ਦੇਣਾ ਪੈਂਦਾ।",
        ]
      ),
    ],
    reviews: [
      ["Customers trust us more now that we have a 1800 number.", "1800 नंबर आने से ग्राहक हम पर ज़्यादा भरोसा करते हैं।", "1800 ਨੰਬਰ ਆਉਣ ਨਾਲ ਗਾਹਕ ਸਾਡੇ 'ਤੇ ਵੱਧ ਭਰੋਸਾ ਕਰਦੇ ਹਨ।"],
      ["Calls reach my mobile, and my own number stays private.", "कॉल मेरे मोबाइल पर आती हैं और मेरा अपना नंबर निजी रहता है।", "ਕਾਲਾਂ ਮੇਰੇ ਮੋਬਾਈਲ 'ਤੇ ਆਉਂਦੀਆਂ ਹਨ ਅਤੇ ਮੇਰਾ ਆਪਣਾ ਨੰਬਰ ਨਿੱਜੀ ਰਹਿੰਦਾ ਹੈ।"],
      ["Simple to set up. We routed it to cloud telephony.", "सेटअप आसान था। हमने इसे क्लाउड टेलीफ़ोनी पर लगाया।", "ਸੈੱਟਅਪ ਸੌਖਾ ਸੀ। ਅਸੀਂ ਇਸਨੂੰ ਕਲਾਊਡ ਟੈਲੀਫ਼ੋਨੀ 'ਤੇ ਲਾਇਆ।"],
    ],
    queries: ["customer service phone", "call center", "telephone helpline"],
  },
  sms: {
    kind: "phone",
    pitch: [
      "Send order updates, payment reminders and offers to customers by SMS, up to 10,000 messages a month. Registration for business SMS in India is assisted, so you do not handle the paperwork alone.",
      "ग्राहकों को ऑर्डर अपडेट, भुगतान रिमाइंडर और ऑफ़र SMS से भेजें, हर महीने 10,000 संदेश तक। भारत में बिज़नेस SMS का रजिस्ट्रेशन सहायता के साथ होता है, इसलिए कागज़ी काम आपको अकेले नहीं करना पड़ता।",
      "ਗਾਹਕਾਂ ਨੂੰ ਆਰਡਰ ਅੱਪਡੇਟ, ਭੁਗਤਾਨ ਰਿਮਾਈਂਡਰ ਅਤੇ ਆਫ਼ਰ SMS ਰਾਹੀਂ ਭੇਜੋ, ਹਰ ਮਹੀਨੇ 10,000 ਸੁਨੇਹਿਆਂ ਤੱਕ। ਭਾਰਤ ਵਿੱਚ ਬਿਜ਼ਨਸ SMS ਦੀ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਸਹਾਇਤਾ ਨਾਲ ਹੁੰਦੀ ਹੈ, ਇਸ ਲਈ ਕਾਗਜ਼ੀ ਕੰਮ ਤੁਹਾਨੂੰ ਇਕੱਲਿਆਂ ਨਹੀਂ ਕਰਨਾ ਪੈਂਦਾ।",
    ],
    good: [
      "Send promotional messages only to people who agreed to receive them. Keep each message short and clear, and say who you are.",
      "प्रचार के संदेश सिर्फ़ उन्हीं को भेजें जिन्होंने उन्हें पाने की सहमति दी है। हर संदेश छोटा और साफ़ रखें, और बताएँ कि आप कौन हैं।",
      "ਪ੍ਰਚਾਰ ਦੇ ਸੁਨੇਹੇ ਸਿਰਫ਼ ਉਨ੍ਹਾਂ ਨੂੰ ਭੇਜੋ ਜਿਨ੍ਹਾਂ ਨੇ ਉਹ ਲੈਣ ਦੀ ਸਹਿਮਤੀ ਦਿੱਤੀ ਹੈ। ਹਰ ਸੁਨੇਹਾ ਛੋਟਾ ਅਤੇ ਸਾਫ਼ ਰੱਖੋ, ਅਤੇ ਦੱਸੋ ਕਿ ਤੁਸੀਂ ਕੌਣ ਹੋ।",
    ],
    faqs: [
      faq(
        ["What is DLT registration?", "DLT रजिस्ट्रेशन क्या है?", "DLT ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਕੀ ਹੈ?"],
        [
          "It is the registration of your sender name and message templates that Indian rules require for business SMS. Support helps you with it.",
          "यह आपके भेजने वाले नाम और संदेश टेम्पलेट का रजिस्ट्रेशन है, जो भारत में बिज़नेस SMS के लिए नियमों के अनुसार ज़रूरी है। सपोर्ट इसमें आपकी मदद करता है।",
          "ਇਹ ਤੁਹਾਡੇ ਭੇਜਣ ਵਾਲੇ ਨਾਂ ਅਤੇ ਸੁਨੇਹਾ ਟੈਂਪਲੇਟ ਦੀ ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਹੈ, ਜੋ ਭਾਰਤ ਵਿੱਚ ਬਿਜ਼ਨਸ SMS ਲਈ ਨਿਯਮਾਂ ਮੁਤਾਬਕ ਜ਼ਰੂਰੀ ਹੈ। ਸਪੋਰਟ ਇਸ ਵਿੱਚ ਤੁਹਾਡੀ ਮਦਦ ਕਰਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["How many messages can I send?", "मैं कितने संदेश भेज सकता हूँ?", "ਮੈਂ ਕਿੰਨੇ ਸੁਨੇਹੇ ਭੇਜ ਸਕਦਾ ਹਾਂ?"],
        [
          "The pack covers 10,000 SMS per month.",
          "यह पैक हर महीने 10,000 SMS कवर करता है।",
          "ਇਹ ਪੈਕ ਹਰ ਮਹੀਨੇ 10,000 SMS ਕਵਰ ਕਰਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["Payment reminders by SMS cut our follow-up calls.", "SMS से भुगतान रिमाइंडर भेजने पर हमारी फ़ॉलो-अप कॉल कम हुईं।", "SMS ਰਾਹੀਂ ਭੁਗਤਾਨ ਰਿਮਾਈਂਡਰ ਭੇਜਣ ਨਾਲ ਸਾਡੀਆਂ ਫ਼ਾਲੋ-ਅੱਪ ਕਾਲਾਂ ਘਟੀਆਂ।"],
      ["Support handled the registration. We only signed.", "रजिस्ट्रेशन सपोर्ट ने संभाला। हमने बस दस्तख़त किए।", "ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਸਪੋਰਟ ਨੇ ਸੰਭਾਲੀ। ਅਸੀਂ ਸਿਰਫ਼ ਦਸਤਖ਼ਤ ਕੀਤੇ।"],
      ["Good for festival offers to our regular customers.", "त्योहार के ऑफ़र अपने नियमित ग्राहकों तक पहुँचाने के लिए अच्छा।", "ਤਿਉਹਾਰ ਦੇ ਆਫ਼ਰ ਆਪਣੇ ਨਿਯਮਿਤ ਗਾਹਕਾਂ ਤੱਕ ਪਹੁੰਚਾਉਣ ਲਈ ਵਧੀਆ।"],
    ],
    queries: ["sms text message phone", "mobile notification", "smartphone messaging"],
  },
  whatsapp: {
    kind: "phone",
    pitch: [
      "A verified WhatsApp channel for your business with a product catalogue, so customers can browse and message you in the app they already use. The starter plan covers 1,000 conversations a month.",
      "आपके कारोबार के लिए वेरिफ़ाइड WhatsApp चैनल, प्रोडक्ट कैटलॉग के साथ, ताकि ग्राहक उसी ऐप में देख और संदेश भेज सकें जिसे वे पहले से इस्तेमाल करते हैं। स्टार्टर प्लान हर महीने 1,000 बातचीत कवर करता है।",
      "ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਲਈ ਵੈਰੀਫ਼ਾਈਡ WhatsApp ਚੈਨਲ, ਪ੍ਰੋਡਕਟ ਕੈਟਾਲਾਗ ਨਾਲ, ਤਾਂ ਜੋ ਗਾਹਕ ਉਸੇ ਐਪ ਵਿੱਚ ਵੇਖ ਅਤੇ ਸੁਨੇਹਾ ਭੇਜ ਸਕਣ ਜੋ ਉਹ ਪਹਿਲਾਂ ਹੀ ਵਰਤਦੇ ਹਨ। ਸਟਾਰਟਰ ਪਲਾਨ ਹਰ ਮਹੀਨੇ 1,000 ਗੱਲਬਾਤਾਂ ਕਵਰ ਕਰਦਾ ਹੈ।",
    ],
    good: [
      "Reply promptly, and message only customers who have agreed to hear from you. Keep the catalogue up to date so customers see what you really have.",
      "जल्दी जवाब दें, और संदेश सिर्फ़ उन्हीं ग्राहकों को भेजें जिन्होंने आपसे सुनने की सहमति दी है। कैटलॉग अपडेट रखें, ताकि ग्राहक वही देखें जो आपके पास सच में है।",
      "ਜਲਦੀ ਜਵਾਬ ਦਿਓ, ਅਤੇ ਸੁਨੇਹੇ ਸਿਰਫ਼ ਉਨ੍ਹਾਂ ਗਾਹਕਾਂ ਨੂੰ ਭੇਜੋ ਜਿਨ੍ਹਾਂ ਨੇ ਤੁਹਾਡੇ ਤੋਂ ਸੁਣਨ ਦੀ ਸਹਿਮਤੀ ਦਿੱਤੀ ਹੈ। ਕੈਟਾਲਾਗ ਅੱਪਡੇਟ ਰੱਖੋ, ਤਾਂ ਜੋ ਗਾਹਕ ਉਹੀ ਵੇਖਣ ਜੋ ਤੁਹਾਡੇ ਕੋਲ ਸੱਚਮੁੱਚ ਹੈ।",
    ],
    faqs: [
      faq(
        ["What is a conversation?", "बातचीत का मतलब क्या है?", "ਗੱਲਬਾਤ ਦਾ ਮਤਲਬ ਕੀ ਹੈ?"],
        [
          "It is a chat window with one customer. The starter plan covers 1,000 of them each month.",
          "यह एक ग्राहक के साथ चैट की अवधि है। स्टार्टर प्लान हर महीने ऐसी 1,000 बातचीत कवर करता है।",
          "ਇਹ ਇੱਕ ਗਾਹਕ ਨਾਲ ਚੈਟ ਦੀ ਮਿਆਦ ਹੈ। ਸਟਾਰਟਰ ਪਲਾਨ ਹਰ ਮਹੀਨੇ ਅਜਿਹੀਆਂ 1,000 ਗੱਲਬਾਤਾਂ ਕਵਰ ਕਰਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["Is the channel verified?", "क्या चैनल वेरिफ़ाइड है?", "ਕੀ ਚੈਨਲ ਵੈਰੀਫ਼ਾਈਡ ਹੈ?"],
        [
          "Yes. The channel is set up as a verified business channel as part of installation.",
          "हाँ। इंस्टॉलेशन के हिस्से के रूप में चैनल वेरिफ़ाइड बिज़नेस चैनल के रूप में सेट होता है।",
          "ਹਾਂ। ਇੰਸਟਾਲੇਸ਼ਨ ਦੇ ਹਿੱਸੇ ਵਜੋਂ ਚੈਨਲ ਵੈਰੀਫ਼ਾਈਡ ਬਿਜ਼ਨਸ ਚੈਨਲ ਵਜੋਂ ਸੈੱਟ ਹੁੰਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["Customers send orders on WhatsApp and we reply with the catalogue.", "ग्राहक WhatsApp पर ऑर्डर भेजते हैं और हम कैटलॉग से जवाब देते हैं।", "ਗਾਹਕ WhatsApp 'ਤੇ ਆਰਡਰ ਭੇਜਦੇ ਹਨ ਅਤੇ ਅਸੀਂ ਕੈਟਾਲਾਗ ਨਾਲ ਜਵਾਬ ਦਿੰਦੇ ਹਾਂ।"],
      ["The verified badge made new customers more comfortable.", "वेरिफ़ाइड बैज से नए ग्राहक ज़्यादा सहज हुए।", "ਵੈਰੀਫ਼ਾਈਡ ਬੈਜ ਨਾਲ ਨਵੇਂ ਗਾਹਕ ਵੱਧ ਸਹਿਜ ਹੋਏ।"],
      ["Easy to start. We answer most questions in a few minutes.", "शुरू करना आसान था। ज़्यादातर सवालों के जवाब कुछ मिनट में देते हैं।", "ਸ਼ੁਰੂ ਕਰਨਾ ਸੌਖਾ ਸੀ। ਜ਼ਿਆਦਾਤਰ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਕੁਝ ਮਿੰਟਾਂ ਵਿੱਚ ਦਿੰਦੇ ਹਾਂ।"],
    ],
    queries: ["smartphone chat messaging", "online shopping phone", "customer support chat"],
  },
  email: {
    kind: "cloud",
    pitch: [
      "Email on your own domain along with documents and video meetings for your team. Your files and messages stay available from any phone or laptop.",
      "अपने डोमेन पर ईमेल, साथ में आपकी टीम के लिए दस्तावेज़ और वीडियो मीटिंग। आपकी फ़ाइलें और संदेश किसी भी फ़ोन या लैपटॉप से उपलब्ध रहते हैं।",
      "ਆਪਣੇ ਡੋਮੇਨ 'ਤੇ ਈਮੇਲ, ਨਾਲ ਤੁਹਾਡੀ ਟੀਮ ਲਈ ਦਸਤਾਵੇਜ਼ ਅਤੇ ਵੀਡੀਓ ਮੀਟਿੰਗਾਂ। ਤੁਹਾਡੀਆਂ ਫ਼ਾਈਲਾਂ ਅਤੇ ਸੁਨੇਹੇ ਕਿਸੇ ਵੀ ਫ਼ੋਨ ਜਾਂ ਲੈਪਟਾਪ ਤੋਂ ਉਪਲਬਧ ਰਹਿੰਦੇ ਹਨ।",
    ],
    good: [
      "Create one account per person and avoid sharing one login among staff. Move your important files here so nothing depends on a single device.",
      "हर व्यक्ति का अलग अकाउंट बनाएँ और स्टाफ़ में एक ही लॉगिन साझा न करें। अपनी ज़रूरी फ़ाइलें यहाँ रखें, ताकि कुछ भी किसी एक डिवाइस पर निर्भर न रहे।",
      "ਹਰ ਵਿਅਕਤੀ ਦਾ ਵੱਖਰਾ ਅਕਾਊਂਟ ਬਣਾਓ ਅਤੇ ਸਟਾਫ਼ ਵਿੱਚ ਇੱਕੋ ਲੌਗਇਨ ਸਾਂਝਾ ਨਾ ਕਰੋ। ਆਪਣੀਆਂ ਜ਼ਰੂਰੀ ਫ਼ਾਈਲਾਂ ਇੱਥੇ ਰੱਖੋ, ਤਾਂ ਜੋ ਕੁਝ ਵੀ ਕਿਸੇ ਇੱਕ ਡਿਵਾਈਸ 'ਤੇ ਨਿਰਭਰ ਨਾ ਰਹੇ।",
    ],
    faqs: [
      faq(
        ["Do I need my own domain?", "क्या मुझे अपना डोमेन चाहिए?", "ਕੀ ਮੈਨੂੰ ਆਪਣਾ ਡੋਮੇਨ ਚਾਹੀਦਾ ਹੈ?"],
        [
          "Business email uses your own domain. If you do not have one, the Website and Domain product in the catalogue can provide it.",
          "बिज़नेस ईमेल आपके अपने डोमेन पर चलता है। अगर आपके पास नहीं है, तो कैटलॉग का वेबसाइट और डोमेन प्रोडक्ट वह दे सकता है।",
          "ਬਿਜ਼ਨਸ ਈਮੇਲ ਤੁਹਾਡੇ ਆਪਣੇ ਡੋਮੇਨ 'ਤੇ ਚੱਲਦੀ ਹੈ। ਜੇ ਤੁਹਾਡੇ ਕੋਲ ਨਹੀਂ ਹੈ, ਤਾਂ ਕੈਟਾਲਾਗ ਦਾ ਵੈੱਬਸਾਈਟ ਅਤੇ ਡੋਮੇਨ ਪ੍ਰੋਡਕਟ ਉਹ ਦੇ ਸਕਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["How is it billed?", "इसका बिल कैसे बनता है?", "ਇਸਦਾ ਬਿੱਲ ਕਿਵੇਂ ਬਣਦਾ ਹੈ?"],
        [
          "It is billed per user, so add accounts only for the people who need them.",
          "इसका बिल प्रति यूज़र बनता है, इसलिए अकाउंट सिर्फ़ उन्हीं के लिए जोड़ें जिन्हें उनकी ज़रूरत है।",
          "ਇਸਦਾ ਬਿੱਲ ਪ੍ਰਤੀ ਯੂਜ਼ਰ ਬਣਦਾ ਹੈ, ਇਸ ਲਈ ਅਕਾਊਂਟ ਸਿਰਫ਼ ਉਨ੍ਹਾਂ ਲਈ ਜੋੜੋ ਜਿਨ੍ਹਾਂ ਨੂੰ ਉਨ੍ਹਾਂ ਦੀ ਲੋੜ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["Our email now ends with our shop name. It looks professional.", "हमारा ईमेल अब दुकान के नाम पर ख़त्म होता है। पेशेवर लगता है।", "ਸਾਡੀ ਈਮੇਲ ਹੁਣ ਦੁਕਾਨ ਦੇ ਨਾਂ 'ਤੇ ਖ਼ਤਮ ਹੁੰਦੀ ਹੈ। ਪੇਸ਼ੇਵਰ ਲੱਗਦੀ ਹੈ।"],
      ["Video meetings with suppliers work without extra tools.", "सप्लायर के साथ वीडियो मीटिंग बिना किसी अतिरिक्त टूल के चलती है।", "ਸਪਲਾਇਰ ਨਾਲ ਵੀਡੀਓ ਮੀਟਿੰਗਾਂ ਬਿਨਾਂ ਕਿਸੇ ਵਾਧੂ ਟੂਲ ਦੇ ਚੱਲਦੀਆਂ ਹਨ।"],
      ["Documents are shared easily across the team.", "टीम में दस्तावेज़ आसानी से साझा हो जाते हैं।", "ਟੀਮ ਵਿੱਚ ਦਸਤਾਵੇਜ਼ ਆਸਾਨੀ ਨਾਲ ਸਾਂਝੇ ਹੋ ਜਾਂਦੇ ਹਨ।"],
    ],
    queries: ["email laptop office", "cloud computing", "team video meeting laptop"],
  },
  backup: {
    kind: "cloud",
    pitch: [
      "Automatic backup of your PCs and phones to the cloud, with 1 TB of space. If a device is lost, stolen or hit by ransomware, your files can be brought back.",
      "आपके PC और फ़ोन का क्लाउड पर अपने आप बैकअप, 1 TB जगह के साथ। डिवाइस खो जाए, चोरी हो जाए या रैनसमवेयर का शिकार हो, तो आपकी फ़ाइलें वापस लाई जा सकती हैं।",
      "ਤੁਹਾਡੇ PC ਅਤੇ ਫ਼ੋਨ ਦਾ ਕਲਾਊਡ 'ਤੇ ਆਪਣੇ ਆਪ ਬੈਕਅੱਪ, 1 TB ਥਾਂ ਨਾਲ। ਡਿਵਾਈਸ ਗੁੰਮ ਹੋ ਜਾਵੇ, ਚੋਰੀ ਹੋ ਜਾਵੇ ਜਾਂ ਰੈਨਸਮਵੇਅਰ ਦਾ ਸ਼ਿਕਾਰ ਹੋਵੇ, ਤਾਂ ਤੁਹਾਡੀਆਂ ਫ਼ਾਈਲਾਂ ਵਾਪਸ ਲਿਆਂਦੀਆਂ ਜਾ ਸਕਦੀਆਂ ਹਨ।",
    ],
    good: [
      "A backup helps only if it runs. Keep your devices connected regularly, and test restoring one file now and then.",
      "बैकअप तभी काम का है जब वह चलता रहे। अपने डिवाइस नियमित रूप से कनेक्ट रखें, और बीच-बीच में एक फ़ाइल वापस लाकर जाँचें।",
      "ਬੈਕਅੱਪ ਤਾਂ ਹੀ ਕੰਮ ਦਾ ਹੈ ਜੇ ਉਹ ਚੱਲਦਾ ਰਹੇ। ਆਪਣੇ ਡਿਵਾਈਸ ਨਿਯਮਿਤ ਕਨੈਕਟ ਰੱਖੋ, ਅਤੇ ਵਿੱਚ-ਵਿੱਚ ਇੱਕ ਫ਼ਾਈਲ ਵਾਪਸ ਲਿਆ ਕੇ ਜਾਂਚੋ।",
    ],
    faqs: [
      faq(
        ["What gets backed up?", "किस चीज़ का बैकअप होता है?", "ਕਿਸ ਚੀਜ਼ ਦਾ ਬੈਕਅੱਪ ਹੁੰਦਾ ਹੈ?"],
        [
          "The files on your PCs and phones, up to 1 TB in total.",
          "आपके PC और फ़ोन की फ़ाइलें, कुल मिलाकर 1 TB तक।",
          "ਤੁਹਾਡੇ PC ਅਤੇ ਫ਼ੋਨ ਦੀਆਂ ਫ਼ਾਈਲਾਂ, ਕੁੱਲ ਮਿਲਾ ਕੇ 1 TB ਤੱਕ।",
        ]
      ),
      faq(
        ["Can I get files back after losing a phone?", "फ़ोन खोने के बाद क्या फ़ाइलें वापस मिल सकती हैं?", "ਫ਼ੋਨ ਗੁੰਮ ਹੋਣ ਤੋਂ ਬਾਅਦ ਕੀ ਫ਼ਾਈਲਾਂ ਵਾਪਸ ਮਿਲ ਸਕਦੀਆਂ ਹਨ?"],
        [
          "Yes. You can restore them from the cloud onto a new device.",
          "हाँ। आप उन्हें क्लाउड से नए डिवाइस पर वापस ला सकते हैं।",
          "ਹਾਂ। ਤੁਸੀਂ ਉਨ੍ਹਾਂ ਨੂੰ ਕਲਾਊਡ ਤੋਂ ਨਵੇਂ ਡਿਵਾਈਸ 'ਤੇ ਵਾਪਸ ਲਿਆ ਸਕਦੇ ਹੋ।",
        ]
      ),
    ],
    reviews: [
      ["My accounts laptop failed and we lost nothing.", "मेरे अकाउंट वाले लैपटॉप ने काम करना बंद किया और हमारा कुछ नहीं गया।", "ਮੇਰੇ ਅਕਾਊਂਟ ਵਾਲੇ ਲੈਪਟਾਪ ਨੇ ਕੰਮ ਕਰਨਾ ਬੰਦ ਕੀਤਾ ਅਤੇ ਸਾਡਾ ਕੁਝ ਨਹੀਂ ਗਿਆ।"],
      ["It runs quietly in the background. I forgot it was there.", "यह चुपचाप बैकग्राउंड में चलता है। मुझे याद ही नहीं रहता कि यह है।", "ਇਹ ਚੁੱਪਚਾਪ ਬੈਕਗ੍ਰਾਊਂਡ ਵਿੱਚ ਚੱਲਦਾ ਹੈ। ਮੈਨੂੰ ਯਾਦ ਹੀ ਨਹੀਂ ਰਹਿੰਦਾ ਕਿ ਇਹ ਹੈ।"],
      ["Restoring a deleted file took only a few minutes.", "मिटाई हुई फ़ाइल वापस लाने में बस कुछ मिनट लगे।", "ਮਿਟਾਈ ਹੋਈ ਫ਼ਾਈਲ ਵਾਪਸ ਲਿਆਉਣ ਵਿੱਚ ਬੱਸ ਕੁਝ ਮਿੰਟ ਲੱਗੇ।"],
    ],
    queries: ["cloud storage backup", "external hard drive data", "data backup server"],
  },
  website: {
    kind: "cloud",
    pitch: [
      "Your own domain name, a simple five-page website builder, hosting and an SSL certificate that shows the padlock in the browser. Customers can find your address, hours and services online.",
      "आपका अपना डोमेन नाम, पाँच पेज वाला आसान वेबसाइट बिल्डर, होस्टिंग और SSL प्रमाणपत्र, जो ब्राउज़र में ताला दिखाता है। ग्राहक ऑनलाइन आपका पता, समय और सेवाएँ देख सकते हैं।",
      "ਤੁਹਾਡਾ ਆਪਣਾ ਡੋਮੇਨ ਨਾਂ, ਪੰਜ ਪੰਨਿਆਂ ਵਾਲਾ ਸੌਖਾ ਵੈੱਬਸਾਈਟ ਬਿਲਡਰ, ਹੋਸਟਿੰਗ ਅਤੇ SSL ਸਰਟੀਫ਼ਿਕੇਟ, ਜੋ ਬ੍ਰਾਊਜ਼ਰ ਵਿੱਚ ਤਾਲਾ ਦਿਖਾਉਂਦਾ ਹੈ। ਗਾਹਕ ਆਨਲਾਈਨ ਤੁਹਾਡਾ ਪਤਾ, ਸਮਾਂ ਅਤੇ ਸੇਵਾਵਾਂ ਵੇਖ ਸਕਦੇ ਹਨ।",
    ],
    good: [
      "Start with the essentials: who you are, what you offer, where you are and how to reach you. You can add more later.",
      "ज़रूरी बातों से शुरू करें: आप कौन हैं, क्या देते हैं, कहाँ हैं और आपसे कैसे संपर्क करें। बाद में और जोड़ सकते हैं।",
      "ਜ਼ਰੂਰੀ ਗੱਲਾਂ ਨਾਲ ਸ਼ੁਰੂ ਕਰੋ: ਤੁਸੀਂ ਕੌਣ ਹੋ, ਕੀ ਦਿੰਦੇ ਹੋ, ਕਿੱਥੇ ਹੋ ਅਤੇ ਤੁਹਾਡੇ ਨਾਲ ਕਿਵੇਂ ਸੰਪਰਕ ਕਰਨਾ ਹੈ। ਬਾਅਦ ਵਿੱਚ ਹੋਰ ਜੋੜ ਸਕਦੇ ਹੋ।",
    ],
    faqs: [
      faq(
        ["Do I need to know coding?", "क्या मुझे कोडिंग आनी चाहिए?", "ਕੀ ਮੈਨੂੰ ਕੋਡਿੰਗ ਆਉਣੀ ਚਾਹੀਦੀ ਹੈ?"],
        [
          "No. The builder is made for simple pages without coding.",
          "नहीं। बिल्डर बिना कोडिंग के सरल पेज बनाने के लिए है।",
          "ਨਹੀਂ। ਬਿਲਡਰ ਬਿਨਾਂ ਕੋਡਿੰਗ ਦੇ ਸਰਲ ਪੰਨੇ ਬਣਾਉਣ ਲਈ ਹੈ।",
        ]
      ),
      faq(
        ["What does SSL do?", "SSL क्या करता है?", "SSL ਕੀ ਕਰਦਾ ਹੈ?"],
        [
          "It secures the connection and shows a padlock, so visitors can trust the site.",
          "यह कनेक्शन को सुरक्षित करता है और ताला दिखाता है, ताकि आने वाले साइट पर भरोसा कर सकें।",
          "ਇਹ ਕਨੈਕਸ਼ਨ ਨੂੰ ਸੁਰੱਖਿਅਤ ਕਰਦਾ ਹੈ ਅਤੇ ਤਾਲਾ ਦਿਖਾਉਂਦਾ ਹੈ, ਤਾਂ ਜੋ ਆਉਣ ਵਾਲੇ ਸਾਈਟ 'ਤੇ ਭਰੋਸਾ ਕਰ ਸਕਣ।",
        ]
      ),
    ],
    reviews: [
      ["We made our site in one afternoon. Customers find us online now.", "हमने एक दोपहर में साइट बना ली। अब ग्राहक हमें ऑनलाइन ढूँढ लेते हैं।", "ਅਸੀਂ ਇੱਕ ਦੁਪਹਿਰ ਵਿੱਚ ਸਾਈਟ ਬਣਾ ਲਈ। ਹੁਣ ਗਾਹਕ ਸਾਨੂੰ ਆਨਲਾਈਨ ਲੱਭ ਲੈਂਦੇ ਹਨ।"],
      ["The padlock in the browser makes visitors feel safe.", "ब्राउज़र का ताला देखकर आने वालों को सुरक्षित लगता है।", "ਬ੍ਰਾਊਜ਼ਰ ਦਾ ਤਾਲਾ ਵੇਖ ਕੇ ਆਉਣ ਵਾਲਿਆਂ ਨੂੰ ਸੁਰੱਖਿਅਤ ਲੱਗਦਾ ਹੈ।"],
      ["Simple builder. Five pages were enough for our shop.", "सरल बिल्डर। हमारी दुकान के लिए पाँच पेज काफ़ी थे।", "ਸਰਲ ਬਿਲਡਰ। ਸਾਡੀ ਦੁਕਾਨ ਲਈ ਪੰਜ ਪੰਨੇ ਕਾਫ਼ੀ ਸਨ।"],
    ],
    queries: ["website design laptop", "web design", "online store website"],
  },
  pos: {
    kind: "cloud",
    pitch: [
      "Billing and inventory on a tablet, ready for GST invoices, with UPI and card payments accepted at your counter. Stock and sales stay in one place, even when you step away.",
      "टैबलेट पर बिलिंग और इन्वेंट्री, GST इनवॉइस के लिए तैयार, और आपके काउंटर पर UPI व कार्ड भुगतान स्वीकार। आप कहीं हट भी जाएँ, तो स्टॉक और बिक्री एक ही जगह रहते हैं।",
      "ਟੈਬਲੇਟ 'ਤੇ ਬਿਲਿੰਗ ਅਤੇ ਇਨਵੈਂਟਰੀ, GST ਇਨਵੌਇਸ ਲਈ ਤਿਆਰ, ਅਤੇ ਤੁਹਾਡੇ ਕਾਊਂਟਰ 'ਤੇ UPI ਅਤੇ ਕਾਰਡ ਭੁਗਤਾਨ ਸਵੀਕਾਰ। ਤੁਸੀਂ ਕਿਤੇ ਹਟ ਵੀ ਜਾਓ, ਤਾਂ ਸਟਾਕ ਅਤੇ ਵਿਕਰੀ ਇੱਕੋ ਥਾਂ ਰਹਿੰਦੇ ਹਨ।",
    ],
    good: [
      "Bill every sale through the system so your stock counts stay right. Keep the tablet charged and connected during business hours.",
      "हर बिक्री का बिल सिस्टम से बनाएँ, ताकि स्टॉक की गिनती सही रहे। कारोबार के समय टैबलेट चार्ज और कनेक्टेड रखें।",
      "ਹਰ ਵਿਕਰੀ ਦਾ ਬਿੱਲ ਸਿਸਟਮ ਰਾਹੀਂ ਬਣਾਓ, ਤਾਂ ਜੋ ਸਟਾਕ ਦੀ ਗਿਣਤੀ ਸਹੀ ਰਹੇ। ਕਾਰੋਬਾਰ ਦੇ ਸਮੇਂ ਟੈਬਲੇਟ ਚਾਰਜ ਅਤੇ ਕਨੈਕਟਡ ਰੱਖੋ।",
    ],
    faqs: [
      faq(
        ["Does it work with UPI and cards?", "क्या यह UPI और कार्ड के साथ चलता है?", "ਕੀ ਇਹ UPI ਅਤੇ ਕਾਰਡ ਨਾਲ ਚੱਲਦਾ ਹੈ?"],
        [
          "Yes. It accepts UPI and card payments at the counter.",
          "हाँ। यह काउंटर पर UPI और कार्ड भुगतान स्वीकार करता है।",
          "ਹਾਂ। ਇਹ ਕਾਊਂਟਰ 'ਤੇ UPI ਅਤੇ ਕਾਰਡ ਭੁਗਤਾਨ ਸਵੀਕਾਰ ਕਰਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["Do I need one for each counter?", "क्या हर काउंटर के लिए एक चाहिए?", "ਕੀ ਹਰ ਕਾਊਂਟਰ ਲਈ ਇੱਕ ਚਾਹੀਦਾ ਹੈ?"],
        [
          "Yes. It is billed per counter, so add one for each billing counter you run.",
          "हाँ। इसका बिल प्रति काउंटर बनता है, इसलिए आप जितने बिलिंग काउंटर चलाते हैं उतने जोड़ें।",
          "ਹਾਂ। ਇਸਦਾ ਬਿੱਲ ਪ੍ਰਤੀ ਕਾਊਂਟਰ ਬਣਦਾ ਹੈ, ਇਸ ਲਈ ਜਿੰਨੇ ਬਿਲਿੰਗ ਕਾਊਂਟਰ ਚਲਾਉਂਦੇ ਹੋ ਉਨੇ ਜੋੜੋ।",
        ]
      ),
    ],
    reviews: [
      ["GST invoices come out right the first time. Month-end is easier.", "GST इनवॉइस पहली बार में सही बनते हैं। महीने का अंत आसान हो गया।", "GST ਇਨਵੌਇਸ ਪਹਿਲੀ ਵਾਰ ਵਿੱਚ ਸਹੀ ਬਣਦੇ ਹਨ। ਮਹੀਨੇ ਦਾ ਅੰਤ ਸੌਖਾ ਹੋ ਗਿਆ।"],
      ["Stock counts are finally correct. I see low items at a glance.", "स्टॉक की गिनती आख़िर सही है। कम माल एक नज़र में दिख जाता है।", "ਸਟਾਕ ਦੀ ਗਿਣਤੀ ਆਖ਼ਰ ਸਹੀ ਹੈ। ਘੱਟ ਮਾਲ ਇੱਕ ਨਜ਼ਰ ਵਿੱਚ ਦਿਸ ਜਾਂਦਾ ਹੈ।"],
      ["Customers pay by UPI or card on the same screen.", "ग्राहक उसी स्क्रीन पर UPI या कार्ड से भुगतान करते हैं।", "ਗਾਹਕ ਉਸੇ ਸਕ੍ਰੀਨ 'ਤੇ UPI ਜਾਂ ਕਾਰਡ ਨਾਲ ਭੁਗਤਾਨ ਕਰਦੇ ਹਨ।"],
    ],
    queries: ["point of sale terminal", "cash register retail", "tablet billing store"],
  },
  endpoint: {
    kind: "shield",
    pitch: [
      "Antivirus and ransomware protection for your PCs and phones. Protection runs in the background on each device and blocks threats before they can lock your files.",
      "आपके PC और फ़ोन के लिए एंटीवायरस और रैनसमवेयर सुरक्षा। सुरक्षा हर डिवाइस पर बैकग्राउंड में चलती है और खतरों को आपकी फ़ाइलें लॉक करने से पहले रोकती है।",
      "ਤੁਹਾਡੇ PC ਅਤੇ ਫ਼ੋਨ ਲਈ ਐਂਟੀਵਾਇਰਸ ਅਤੇ ਰੈਨਸਮਵੇਅਰ ਸੁਰੱਖਿਆ। ਸੁਰੱਖਿਆ ਹਰ ਡਿਵਾਈਸ 'ਤੇ ਬੈਕਗ੍ਰਾਊਂਡ ਵਿੱਚ ਚੱਲਦੀ ਹੈ ਅਤੇ ਖ਼ਤਰਿਆਂ ਨੂੰ ਤੁਹਾਡੀਆਂ ਫ਼ਾਈਲਾਂ ਲਾਕ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਰੋਕਦੀ ਹੈ।",
    ],
    good: [
      "Cover every device that holds business data, including staff phones. Pair it with a regular backup, because no protection is perfect.",
      "हर उस डिवाइस को कवर करें जिसमें कारोबार का डेटा है, स्टाफ़ के फ़ोन समेत। इसके साथ नियमित बैकअप रखें, क्योंकि कोई भी सुरक्षा पूरी तरह पक्की नहीं होती।",
      "ਹਰ ਉਸ ਡਿਵਾਈਸ ਨੂੰ ਕਵਰ ਕਰੋ ਜਿਸ ਵਿੱਚ ਕਾਰੋਬਾਰ ਦਾ ਡੇਟਾ ਹੈ, ਸਟਾਫ਼ ਦੇ ਫ਼ੋਨਾਂ ਸਮੇਤ। ਇਸਦੇ ਨਾਲ ਨਿਯਮਿਤ ਬੈਕਅੱਪ ਰੱਖੋ, ਕਿਉਂਕਿ ਕੋਈ ਵੀ ਸੁਰੱਖਿਆ ਪੂਰੀ ਤਰ੍ਹਾਂ ਪੱਕੀ ਨਹੀਂ ਹੁੰਦੀ।",
    ],
    faqs: [
      faq(
        ["Which devices are covered?", "कौन से डिवाइस कवर होते हैं?", "ਕਿਹੜੇ ਡਿਵਾਈਸ ਕਵਰ ਹੁੰਦੇ ਹਨ?"],
        [
          "PCs and phones. It is billed per device, so count the ones that hold business data.",
          "PC और फ़ोन। इसका बिल प्रति डिवाइस बनता है, इसलिए कारोबार का डेटा रखने वाले डिवाइस गिनें।",
          "PC ਅਤੇ ਫ਼ੋਨ। ਇਸਦਾ ਬਿੱਲ ਪ੍ਰਤੀ ਡਿਵਾਈਸ ਬਣਦਾ ਹੈ, ਇਸ ਲਈ ਕਾਰੋਬਾਰ ਦਾ ਡੇਟਾ ਰੱਖਣ ਵਾਲੇ ਡਿਵਾਈਸ ਗਿਣੋ।",
        ]
      ),
      faq(
        ["Does it stop ransomware?", "क्या यह रैनसमवेयर रोकता है?", "ਕੀ ਇਹ ਰੈਨਸਮਵੇਅਰ ਰੋਕਦਾ ਹੈ?"],
        [
          "It is designed to detect and block it. A cloud backup is still the best second layer.",
          "इसे उसे पहचानने और रोकने के लिए बनाया गया है। क्लाउड बैकअप फिर भी सबसे अच्छी दूसरी परत है।",
          "ਇਸਨੂੰ ਉਸਨੂੰ ਪਛਾਣਨ ਅਤੇ ਰੋਕਣ ਲਈ ਬਣਾਇਆ ਗਿਆ ਹੈ। ਕਲਾਊਡ ਬੈਕਅੱਪ ਫਿਰ ਵੀ ਸਭ ਤੋਂ ਵਧੀਆ ਦੂਜੀ ਪਰਤ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["It blocked a fake invoice file before anyone opened it.", "इसने एक नकली इनवॉइस फ़ाइल को किसी के खोलने से पहले ही रोक दिया।", "ਇਸਨੇ ਇੱਕ ਨਕਲੀ ਇਨਵੌਇਸ ਫ਼ਾਈਲ ਨੂੰ ਕਿਸੇ ਦੇ ਖੋਲ੍ਹਣ ਤੋਂ ਪਹਿਲਾਂ ਹੀ ਰੋਕ ਦਿੱਤਾ।"],
      ["No slowdown on our older computers. We hardly notice it.", "हमारे पुराने कंप्यूटरों पर कोई सुस्ती नहीं। हमें इसका पता ही नहीं चलता।", "ਸਾਡੇ ਪੁਰਾਣੇ ਕੰਪਿਊਟਰਾਂ 'ਤੇ ਕੋਈ ਸੁਸਤੀ ਨਹੀਂ। ਸਾਨੂੰ ਇਸਦਾ ਪਤਾ ਹੀ ਨਹੀਂ ਲੱਗਦਾ।"],
      ["Staff phones are covered too. That gave me peace of mind.", "स्टाफ़ के फ़ोन भी कवर हैं। इससे मुझे तसल्ली मिली।", "ਸਟਾਫ਼ ਦੇ ਫ਼ੋਨ ਵੀ ਕਵਰ ਹਨ। ਇਸ ਨਾਲ ਮੈਨੂੰ ਤਸੱਲੀ ਮਿਲੀ।"],
    ],
    queries: ["cyber security shield", "antivirus protection computer", "laptop security lock"],
  },
  firewall: {
    kind: "shield",
    pitch: [
      "A next-generation firewall installed at your site and managed by the Accel SOC, the security operations team. It watches the traffic going in and out of your network and blocks what should not get through.",
      "आपकी साइट पर लगा नेक्स्ट-जेनरेशन फ़ायरवॉल, जिसे Accel SOC, यानी सुरक्षा संचालन टीम, संभालती है। यह आपके नेटवर्क में आने-जाने वाले ट्रैफ़िक पर नज़र रखता है और जो नहीं गुज़रना चाहिए उसे रोकता है।",
      "ਤੁਹਾਡੀ ਸਾਈਟ 'ਤੇ ਲੱਗਾ ਨੈਕਸਟ-ਜਨਰੇਸ਼ਨ ਫ਼ਾਇਰਵਾਲ, ਜਿਸਨੂੰ Accel SOC, ਯਾਨੀ ਸੁਰੱਖਿਆ ਸੰਚਾਲਨ ਟੀਮ, ਸੰਭਾਲਦੀ ਹੈ। ਇਹ ਤੁਹਾਡੇ ਨੈੱਟਵਰਕ ਵਿੱਚ ਆਉਣ-ਜਾਣ ਵਾਲੇ ਟ੍ਰੈਫ਼ਿਕ 'ਤੇ ਨਜ਼ਰ ਰੱਖਦਾ ਹੈ ਅਤੇ ਜੋ ਨਹੀਂ ਲੰਘਣਾ ਚਾਹੀਦਾ ਉਸਨੂੰ ਰੋਕਦਾ ਹੈ।",
    ],
    good: [
      "It protects the whole site, so every device behind it benefits. Share a list of the devices and services you use, so the rules can be set sensibly.",
      "यह पूरी साइट की रक्षा करता है, इसलिए इसके पीछे के हर डिवाइस को फ़ायदा मिलता है। अपने डिवाइस और सेवाओं की सूची दें, ताकि नियम समझदारी से तय हों।",
      "ਇਹ ਪੂਰੀ ਸਾਈਟ ਦੀ ਰੱਖਿਆ ਕਰਦਾ ਹੈ, ਇਸ ਲਈ ਇਸਦੇ ਪਿੱਛੇ ਦੇ ਹਰ ਡਿਵਾਈਸ ਨੂੰ ਫ਼ਾਇਦਾ ਮਿਲਦਾ ਹੈ। ਆਪਣੇ ਡਿਵਾਈਸਾਂ ਅਤੇ ਸੇਵਾਵਾਂ ਦੀ ਸੂਚੀ ਦਿਓ, ਤਾਂ ਜੋ ਨਿਯਮ ਸਮਝਦਾਰੀ ਨਾਲ ਤੈਅ ਹੋਣ।",
    ],
    faqs: [
      faq(
        ["Who manages the firewall?", "फ़ायरवॉल कौन संभालता है?", "ਫ਼ਾਇਰਵਾਲ ਕੌਣ ਸੰਭਾਲਦਾ ਹੈ?"],
        [
          "The Accel SOC manages it, so you do not need your own IT team.",
          "इसे Accel SOC संभालता है, इसलिए आपको अपनी IT टीम की ज़रूरत नहीं।",
          "ਇਸਨੂੰ Accel SOC ਸੰਭਾਲਦਾ ਹੈ, ਇਸ ਲਈ ਤੁਹਾਨੂੰ ਆਪਣੀ IT ਟੀਮ ਦੀ ਲੋੜ ਨਹੀਂ।",
        ]
      ),
      faq(
        ["Will it slow my internet?", "क्या यह मेरा इंटरनेट धीमा करेगा?", "ਕੀ ਇਹ ਮੇਰਾ ਇੰਟਰਨੈੱਟ ਹੌਲੀ ਕਰੇਗਾ?"],
        [
          "A firewall inspects traffic, so choose a connection speed that suits the size of your site.",
          "फ़ायरवॉल ट्रैफ़िक की जाँच करता है, इसलिए अपनी साइट के आकार के हिसाब से कनेक्शन की स्पीड चुनें।",
          "ਫ਼ਾਇਰਵਾਲ ਟ੍ਰੈਫ਼ਿਕ ਦੀ ਜਾਂਚ ਕਰਦਾ ਹੈ, ਇਸ ਲਈ ਆਪਣੀ ਸਾਈਟ ਦੇ ਆਕਾਰ ਮੁਤਾਬਕ ਕਨੈਕਸ਼ਨ ਦੀ ਸਪੀਡ ਚੁਣੋ।",
        ]
      ),
    ],
    reviews: [
      ["We have no IT person. The managed service covers that gap.", "हमारे पास IT व्यक्ति नहीं है। मैनेज्ड सेवा वह कमी पूरी करती है।", "ਸਾਡੇ ਕੋਲ IT ਵਿਅਕਤੀ ਨਹੀਂ ਹੈ। ਮੈਨੇਜਡ ਸੇਵਾ ਉਹ ਕਮੀ ਪੂਰੀ ਕਰਦੀ ਹੈ।"],
      ["Installation took a few days, but the site feels safer now.", "इंस्टॉलेशन में कुछ दिन लगे, पर अब साइट ज़्यादा सुरक्षित लगती है।", "ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਕੁਝ ਦਿਨ ਲੱਗੇ, ਪਰ ਹੁਣ ਸਾਈਟ ਵੱਧ ਸੁਰੱਖਿਅਤ ਲੱਗਦੀ ਹੈ।"],
      ["Our machine network and office network are now protected.", "हमारा मशीन नेटवर्क और दफ़्तर का नेटवर्क अब सुरक्षित हैं।", "ਸਾਡਾ ਮਸ਼ੀਨ ਨੈੱਟਵਰਕ ਅਤੇ ਦਫ਼ਤਰ ਦਾ ਨੈੱਟਵਰਕ ਹੁਣ ਸੁਰੱਖਿਅਤ ਹਨ।"],
    ],
    queries: ["firewall network security", "server room security", "cyber security lock"],
  },
  wifi: {
    kind: "ap",
    pitch: [
      "A managed Wi-Fi access point with a separate network for your customers, so guests never reach your billing devices. Content filtering keeps unsuitable websites off your Wi-Fi.",
      "मैनेज्ड Wi-Fi एक्सेस पॉइंट, जिसमें आपके ग्राहकों के लिए अलग नेटवर्क है, ताकि मेहमान आपके बिलिंग डिवाइस तक न पहुँचें। कंटेंट फ़िल्टरिंग अनुचित वेबसाइटों को आपके Wi-Fi से दूर रखती है।",
      "ਮੈਨੇਜਡ Wi-Fi ਐਕਸੈਸ ਪੁਆਇੰਟ, ਜਿਸ ਵਿੱਚ ਤੁਹਾਡੇ ਗਾਹਕਾਂ ਲਈ ਵੱਖਰਾ ਨੈੱਟਵਰਕ ਹੈ, ਤਾਂ ਜੋ ਮਹਿਮਾਨ ਤੁਹਾਡੇ ਬਿਲਿੰਗ ਡਿਵਾਈਸਾਂ ਤੱਕ ਨਾ ਪਹੁੰਚਣ। ਕੰਟੈਂਟ ਫ਼ਿਲਟਰਿੰਗ ਅਣਉਚਿਤ ਵੈੱਬਸਾਈਟਾਂ ਨੂੰ ਤੁਹਾਡੇ Wi-Fi ਤੋਂ ਦੂਰ ਰੱਖਦੀ ਹੈ।",
    ],
    good: [
      "Give guests the guest network name and keep the staff network password private. Place the access point in the middle of the space for even coverage.",
      "मेहमानों को गेस्ट नेटवर्क का नाम दें और स्टाफ़ नेटवर्क का पासवर्ड निजी रखें। एक समान कवरेज के लिए एक्सेस पॉइंट जगह के बीच में लगाएँ।",
      "ਮਹਿਮਾਨਾਂ ਨੂੰ ਗੈਸਟ ਨੈੱਟਵਰਕ ਦਾ ਨਾਂ ਦਿਓ ਅਤੇ ਸਟਾਫ਼ ਨੈੱਟਵਰਕ ਦਾ ਪਾਸਵਰਡ ਨਿੱਜੀ ਰੱਖੋ। ਇੱਕਸਾਰ ਕਵਰੇਜ ਲਈ ਐਕਸੈਸ ਪੁਆਇੰਟ ਥਾਂ ਦੇ ਵਿਚਕਾਰ ਲਾਓ।",
    ],
    faqs: [
      faq(
        ["Why a separate guest network?", "अलग गेस्ट नेटवर्क क्यों?", "ਵੱਖਰਾ ਗੈਸਟ ਨੈੱਟਵਰਕ ਕਿਉਂ?"],
        [
          "It keeps customers away from your billing and staff devices.",
          "यह ग्राहकों को आपके बिलिंग और स्टाफ़ डिवाइस से दूर रखता है।",
          "ਇਹ ਗਾਹਕਾਂ ਨੂੰ ਤੁਹਾਡੇ ਬਿਲਿੰਗ ਅਤੇ ਸਟਾਫ਼ ਡਿਵਾਈਸਾਂ ਤੋਂ ਦੂਰ ਰੱਖਦਾ ਹੈ।",
        ]
      ),
      faq(
        ["Does it block websites?", "क्या यह वेबसाइटें ब्लॉक करता है?", "ਕੀ ਇਹ ਵੈੱਬਸਾਈਟਾਂ ਬਲੌਕ ਕਰਦਾ ਹੈ?"],
        [
          "Yes. Content filtering is included.",
          "हाँ। कंटेंट फ़िल्टरिंग शामिल है।",
          "ਹਾਂ। ਕੰਟੈਂਟ ਫ਼ਿਲਟਰਿੰਗ ਸ਼ਾਮਲ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["Customers get Wi-Fi while our billing system stays private.", "ग्राहकों को Wi-Fi मिलता है और हमारा बिलिंग सिस्टम निजी रहता है।", "ਗਾਹਕਾਂ ਨੂੰ Wi-Fi ਮਿਲਦਾ ਹੈ ਅਤੇ ਸਾਡਾ ਬਿਲਿੰਗ ਸਿਸਟਮ ਨਿੱਜੀ ਰਹਿੰਦਾ ਹੈ।"],
      ["Coverage reaches the back of the shop. No more dead corners.", "कवरेज दुकान के पीछे तक पहुँचता है। अब कोई कोना बंद नहीं।", "ਕਵਰੇਜ ਦੁਕਾਨ ਦੇ ਪਿੱਛੇ ਤੱਕ ਪਹੁੰਚਦੀ ਹੈ। ਹੁਣ ਕੋਈ ਕੋਨਾ ਬੰਦ ਨਹੀਂ।"],
      ["Content filtering keeps staff on work sites during hours.", "कंटेंट फ़िल्टरिंग से स्टाफ़ काम के समय काम की साइटों पर रहता है।", "ਕੰਟੈਂਟ ਫ਼ਿਲਟਰਿੰਗ ਨਾਲ ਸਟਾਫ਼ ਕੰਮ ਦੇ ਸਮੇਂ ਕੰਮ ਦੀਆਂ ਸਾਈਟਾਂ 'ਤੇ ਰਹਿੰਦਾ ਹੈ।"],
    ],
    queries: ["wifi access point", "wireless router office", "wifi router ceiling"],
  },
  cctv: {
    kind: "cctv",
    pitch: [
      "An HD camera that records to the cloud and keeps 30 days of video, which you can watch live from a mobile app. Even when the shop is closed, you can check on it from your phone.",
      "HD कैमरा, जो क्लाउड पर रिकॉर्ड करता है और 30 दिन का वीडियो रखता है, जिसे आप मोबाइल ऐप से लाइव देख सकते हैं। दुकान बंद हो तब भी आप अपने फ़ोन से उसे देख सकते हैं।",
      "HD ਕੈਮਰਾ, ਜੋ ਕਲਾਊਡ 'ਤੇ ਰਿਕਾਰਡ ਕਰਦਾ ਹੈ ਅਤੇ 30 ਦਿਨ ਦੀ ਵੀਡੀਓ ਰੱਖਦਾ ਹੈ, ਜਿਸਨੂੰ ਤੁਸੀਂ ਮੋਬਾਈਲ ਐਪ ਤੋਂ ਲਾਈਵ ਵੇਖ ਸਕਦੇ ਹੋ। ਦੁਕਾਨ ਬੰਦ ਹੋਵੇ ਤਾਂ ਵੀ ਤੁਸੀਂ ਆਪਣੇ ਫ਼ੋਨ ਤੋਂ ਉਸਨੂੰ ਵੇਖ ਸਕਦੇ ਹੋ।",
    ],
    good: [
      "Place cameras at the entrance, the cash counter and the stockroom. Tell staff and visitors that cameras are in use.",
      "कैमरे प्रवेश द्वार, कैश काउंटर और स्टॉकरूम पर लगाएँ। स्टाफ़ और आने वालों को बताएँ कि कैमरे लगे हैं।",
      "ਕੈਮਰੇ ਪ੍ਰਵੇਸ਼ ਦੁਆਰ, ਕੈਸ਼ ਕਾਊਂਟਰ ਅਤੇ ਸਟੋਰਰੂਮ 'ਤੇ ਲਾਓ। ਸਟਾਫ਼ ਅਤੇ ਆਉਣ ਵਾਲਿਆਂ ਨੂੰ ਦੱਸੋ ਕਿ ਕੈਮਰੇ ਲੱਗੇ ਹਨ।",
    ],
    faqs: [
      faq(
        ["How long is the video kept?", "वीडियो कितने दिन रखा जाता है?", "ਵੀਡੀਓ ਕਿੰਨੇ ਦਿਨ ਰੱਖੀ ਜਾਂਦੀ ਹੈ?"],
        [
          "Recordings are kept in the cloud for 30 days.",
          "रिकॉर्डिंग क्लाउड में 30 दिन रखी जाती हैं।",
          "ਰਿਕਾਰਡਿੰਗਾਂ ਕਲਾਊਡ ਵਿੱਚ 30 ਦਿਨ ਰੱਖੀਆਂ ਜਾਂਦੀਆਂ ਹਨ।",
        ]
      ),
      faq(
        ["Can I watch on my phone?", "क्या मैं अपने फ़ोन पर देख सकता हूँ?", "ਕੀ ਮੈਂ ਆਪਣੇ ਫ਼ੋਨ 'ਤੇ ਵੇਖ ਸਕਦਾ ਹਾਂ?"],
        [
          "Yes. You can view the camera through the mobile app.",
          "हाँ। आप मोबाइल ऐप से कैमरा देख सकते हैं।",
          "ਹਾਂ। ਤੁਸੀਂ ਮੋਬਾਈਲ ਐਪ ਰਾਹੀਂ ਕੈਮਰਾ ਵੇਖ ਸਕਦੇ ਹੋ।",
        ]
      ),
    ],
    reviews: [
      ["I check the shop from home after closing. Very reassuring.", "बंद करने के बाद मैं घर से दुकान देख लेता हूँ। बहुत तसल्ली मिलती है।", "ਬੰਦ ਕਰਨ ਤੋਂ ਬਾਅਦ ਮੈਂ ਘਰੋਂ ਦੁਕਾਨ ਵੇਖ ਲੈਂਦਾ ਹਾਂ। ਬਹੁਤ ਤਸੱਲੀ ਮਿਲਦੀ ਹੈ।"],
      ["Recordings saved us from a dispute about a missing delivery.", "रिकॉर्डिंग ने एक गुम डिलीवरी के विवाद से हमें बचाया।", "ਰਿਕਾਰਡਿੰਗ ਨੇ ਇੱਕ ਗੁੰਮ ਡਿਲੀਵਰੀ ਦੇ ਵਿਵਾਦ ਤੋਂ ਸਾਨੂੰ ਬਚਾਇਆ।"],
      ["Picture is clear and the app is easy to use.", "तस्वीर साफ़ है और ऐप चलाना आसान है।", "ਤਸਵੀਰ ਸਾਫ਼ ਹੈ ਅਤੇ ਐਪ ਚਲਾਉਣੀ ਸੌਖੀ ਹੈ।"],
    ],
    queries: ["cctv security camera", "surveillance camera building", "ip camera wall"],
  },
  iot: {
    kind: "sensor",
    pitch: [
      "An IoT SIM with a sensor kit that tracks whether your machines are running and how much energy they use. You see idle time and power use on your phone instead of walking the floor.",
      "IoT SIM के साथ सेंसर किट, जो बताती है कि आपकी मशीनें चल रही हैं या नहीं और कितनी ऊर्जा इस्तेमाल हो रही है। फ़र्श पर घूमने की बजाय आप अपने फ़ोन पर बेकार खड़े रहने का समय और बिजली का उपयोग देखते हैं।",
      "IoT SIM ਨਾਲ ਸੈਂਸਰ ਕਿੱਟ, ਜੋ ਦੱਸਦੀ ਹੈ ਕਿ ਤੁਹਾਡੀਆਂ ਮਸ਼ੀਨਾਂ ਚੱਲ ਰਹੀਆਂ ਹਨ ਜਾਂ ਨਹੀਂ ਅਤੇ ਕਿੰਨੀ ਊਰਜਾ ਵਰਤ ਰਹੀਆਂ ਹਨ। ਫ਼ਰਸ਼ 'ਤੇ ਘੁੰਮਣ ਦੀ ਥਾਂ ਤੁਸੀਂ ਆਪਣੇ ਫ਼ੋਨ 'ਤੇ ਬੇਕਾਰ ਖੜ੍ਹੇ ਰਹਿਣ ਦਾ ਸਮਾਂ ਅਤੇ ਬਿਜਲੀ ਦੀ ਵਰਤੋਂ ਵੇਖਦੇ ਹੋ।",
    ],
    good: [
      "Start with the one or two machines that matter most, learn from the readings, then add more. Decide in advance who will act when an alert arrives.",
      "सबसे ज़रूरी एक-दो मशीनों से शुरू करें, रीडिंग से सीखें, फिर और जोड़ें। पहले से तय कर लें कि अलर्ट आने पर कौन कार्रवाई करेगा।",
      "ਸਭ ਤੋਂ ਜ਼ਰੂਰੀ ਇੱਕ-ਦੋ ਮਸ਼ੀਨਾਂ ਨਾਲ ਸ਼ੁਰੂ ਕਰੋ, ਰੀਡਿੰਗ ਤੋਂ ਸਿੱਖੋ, ਫਿਰ ਹੋਰ ਜੋੜੋ। ਪਹਿਲਾਂ ਤੋਂ ਤੈਅ ਕਰ ਲਓ ਕਿ ਅਲਰਟ ਆਉਣ 'ਤੇ ਕੌਣ ਕਾਰਵਾਈ ਕਰੇਗਾ।",
    ],
    faqs: [
      faq(
        ["What does the kit measure?", "किट क्या मापती है?", "ਕਿੱਟ ਕੀ ਮਾਪਦੀ ਹੈ?"],
        [
          "Machine uptime and energy use.",
          "मशीन का चलने का समय और ऊर्जा का उपयोग।",
          "ਮਸ਼ੀਨ ਦਾ ਚੱਲਣ ਦਾ ਸਮਾਂ ਅਤੇ ਊਰਜਾ ਦੀ ਵਰਤੋਂ।",
        ]
      ),
      faq(
        ["Does it need my Wi-Fi?", "क्या इसे मेरे Wi-Fi की ज़रूरत है?", "ਕੀ ਇਸਨੂੰ ਮੇਰੇ Wi-Fi ਦੀ ਲੋੜ ਹੈ?"],
        [
          "No. It comes with an IoT SIM and connects through it.",
          "नहीं। यह IoT SIM के साथ आता है और उसी से जुड़ता है।",
          "ਨਹੀਂ। ਇਹ IoT SIM ਨਾਲ ਆਉਂਦਾ ਹੈ ਅਤੇ ਉਸੇ ਰਾਹੀਂ ਜੁੜਦਾ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["We found a machine running idle all night and fixed it.", "हमने देखा कि एक मशीन रात भर बेकार चल रही थी और उसे ठीक किया।", "ਅਸੀਂ ਵੇਖਿਆ ਕਿ ਇੱਕ ਮਸ਼ੀਨ ਸਾਰੀ ਰਾਤ ਬੇਕਾਰ ਚੱਲ ਰਹੀ ਸੀ ਅਤੇ ਉਸਨੂੰ ਠੀਕ ਕੀਤਾ।"],
      ["Installation took time, but now I see the floor on my phone.", "इंस्टॉलेशन में समय लगा, पर अब मैं फ़ोन पर फ़र्श देखता हूँ।", "ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਸਮਾਂ ਲੱਗਿਆ, ਪਰ ਹੁਣ ਮੈਂ ਫ਼ੋਨ 'ਤੇ ਫ਼ਰਸ਼ ਵੇਖਦਾ ਹਾਂ।"],
      ["Energy readings helped us plan machine timings.", "ऊर्जा रीडिंग से हमें मशीनों का समय तय करने में मदद मिली।", "ਊਰਜਾ ਰੀਡਿੰਗ ਨਾਲ ਸਾਨੂੰ ਮਸ਼ੀਨਾਂ ਦਾ ਸਮਾਂ ਤੈਅ ਕਰਨ ਵਿੱਚ ਮਦਦ ਮਿਲੀ।"],
    ],
    queries: ["iot sensor", "industrial machine factory", "smart factory sensor"],
  },
  fleet: {
    kind: "van",
    pitch: [
      "A GPS tracker with an IoT SIM that shows where each vehicle is on a live dashboard. You can answer customers quickly when they ask where their delivery is.",
      "IoT SIM वाला GPS ट्रैकर, जो लाइव डैशबोर्ड पर दिखाता है कि हर वाहन कहाँ है। ग्राहक जब पूछें कि उनकी डिलीवरी कहाँ है, तो आप जल्दी जवाब दे सकते हैं।",
      "IoT SIM ਵਾਲਾ GPS ਟ੍ਰੈਕਰ, ਜੋ ਲਾਈਵ ਡੈਸ਼ਬੋਰਡ 'ਤੇ ਦਿਖਾਉਂਦਾ ਹੈ ਕਿ ਹਰ ਵਾਹਨ ਕਿੱਥੇ ਹੈ। ਗਾਹਕ ਜਦੋਂ ਪੁੱਛਣ ਕਿ ਉਨ੍ਹਾਂ ਦੀ ਡਿਲੀਵਰੀ ਕਿੱਥੇ ਹੈ, ਤਾਂ ਤੁਸੀਂ ਜਲਦੀ ਜਵਾਬ ਦੇ ਸਕਦੇ ਹੋ।",
    ],
    good: [
      "Fix a tracker to every vehicle and tell your drivers about it. Use the live view to plan deliveries and to respond to customers.",
      "हर वाहन में ट्रैकर लगाएँ और अपने ड्राइवरों को इसके बारे में बताएँ। डिलीवरी की योजना बनाने और ग्राहकों को जवाब देने के लिए लाइव व्यू का उपयोग करें।",
      "ਹਰ ਵਾਹਨ ਵਿੱਚ ਟ੍ਰੈਕਰ ਲਾਓ ਅਤੇ ਆਪਣੇ ਡਰਾਈਵਰਾਂ ਨੂੰ ਇਸ ਬਾਰੇ ਦੱਸੋ। ਡਿਲੀਵਰੀ ਦੀ ਯੋਜਨਾ ਬਣਾਉਣ ਅਤੇ ਗਾਹਕਾਂ ਨੂੰ ਜਵਾਬ ਦੇਣ ਲਈ ਲਾਈਵ ਵਿਊ ਵਰਤੋ।",
    ],
    faqs: [
      faq(
        ["How is it billed?", "इसका बिल कैसे बनता है?", "ਇਸਦਾ ਬਿੱਲ ਕਿਵੇਂ ਬਣਦਾ ਹੈ?"],
        [
          "It is billed per vehicle, so add one tracker for each vehicle you want to follow.",
          "इसका बिल प्रति वाहन बनता है, इसलिए जितने वाहनों को ट्रैक करना है उतने ट्रैकर जोड़ें।",
          "ਇਸਦਾ ਬਿੱਲ ਪ੍ਰਤੀ ਵਾਹਨ ਬਣਦਾ ਹੈ, ਇਸ ਲਈ ਜਿੰਨੇ ਵਾਹਨਾਂ ਨੂੰ ਟ੍ਰੈਕ ਕਰਨਾ ਹੈ ਉਨੇ ਟ੍ਰੈਕਰ ਜੋੜੋ।",
        ]
      ),
      faq(
        ["Do I need a phone in the vehicle?", "क्या वाहन में फ़ोन चाहिए?", "ਕੀ ਵਾਹਨ ਵਿੱਚ ਫ਼ੋਨ ਚਾਹੀਦਾ ਹੈ?"],
        [
          "No. The tracker has its own IoT SIM.",
          "नहीं। ट्रैकर की अपनी IoT SIM होती है।",
          "ਨਹੀਂ। ਟ੍ਰੈਕਰ ਦੀ ਆਪਣੀ IoT SIM ਹੁੰਦੀ ਹੈ।",
        ]
      ),
    ],
    reviews: [
      ["I can tell customers exactly where their delivery is.", "मैं ग्राहकों को ठीक-ठीक बता सकता हूँ कि उनकी डिलीवरी कहाँ है।", "ਮੈਂ ਗਾਹਕਾਂ ਨੂੰ ਠੀਕ-ਠੀਕ ਦੱਸ ਸਕਦਾ ਹਾਂ ਕਿ ਉਨ੍ਹਾਂ ਦੀ ਡਿਲੀਵਰੀ ਕਿੱਥੇ ਹੈ।"],
      ["The dashboard is simple. My drivers accepted it quickly.", "डैशबोर्ड सरल है। मेरे ड्राइवरों ने इसे जल्दी अपना लिया।", "ਡੈਸ਼ਬੋਰਡ ਸਰਲ ਹੈ। ਮੇਰੇ ਡਰਾਈਵਰਾਂ ਨੇ ਇਸਨੂੰ ਜਲਦੀ ਅਪਣਾ ਲਿਆ।"],
      ["Easy to fit. We tracked three vehicles from day one.", "लगाना आसान है। हमने पहले दिन से तीन वाहन ट्रैक किए।", "ਲਾਉਣਾ ਸੌਖਾ ਹੈ। ਅਸੀਂ ਪਹਿਲੇ ਦਿਨ ਤੋਂ ਤਿੰਨ ਵਾਹਨ ਟ੍ਰੈਕ ਕੀਤੇ।"],
    ],
    queries: ["delivery van", "gps tracking map", "logistics truck fleet"],
  },
};

// ---------- generic reviews (3 are mixed with 3 slot-specific ones) ----------
const GENERIC_REVIEWS: T3[] = [
  ["The price matched the quote exactly. No surprises on the bill.", "कीमत कोट से ठीक मेल खाई। बिल में कोई चौंकाने वाली बात नहीं।", "ਕੀਮਤ ਕੋਟ ਨਾਲ ਬਿਲਕੁਲ ਮੇਲ ਖਾਂਦੀ ਸੀ। ਬਿੱਲ ਵਿੱਚ ਕੋਈ ਹੈਰਾਨੀ ਨਹੀਂ।"],
  ["Installation happened on the promised day.", "इंस्टॉलेशन वादे वाले दिन ही हो गया।", "ਇੰਸਟਾਲੇਸ਼ਨ ਵਾਅਦੇ ਵਾਲੇ ਦਿਨ ਹੀ ਹੋ ਗਈ।"],
  ["Does the job, but support could be faster.", "काम हो जाता है, पर सपोर्ट और तेज़ हो सकता है।", "ਕੰਮ ਹੋ ਜਾਂਦਾ ਹੈ, ਪਰ ਸਪੋਰਟ ਹੋਰ ਤੇਜ਼ ਹੋ ਸਕਦਾ ਹੈ।"],
  ["Clear explanation of every line. I knew what I was paying for.", "हर लाइन की साफ़ जानकारी मिली। मुझे पता था मैं किस चीज़ के लिए भुगतान कर रहा हूँ।", "ਹਰ ਲਾਈਨ ਦੀ ਸਾਫ਼ ਜਾਣਕਾਰੀ ਮਿਲੀ। ਮੈਨੂੰ ਪਤਾ ਸੀ ਮੈਂ ਕਿਸ ਚੀਜ਼ ਲਈ ਭੁਗਤਾਨ ਕਰ ਰਿਹਾ ਹਾਂ।"],
  ["Fine for our needs. Setup took a little longer than expected.", "हमारी ज़रूरत के लिए ठीक है। सेटअप में उम्मीद से थोड़ा ज़्यादा समय लगा।", "ਸਾਡੀ ਲੋੜ ਲਈ ਠੀਕ ਹੈ। ਸੈੱਟਅਪ ਵਿੱਚ ਉਮੀਦ ਤੋਂ ਥੋੜ੍ਹਾ ਵੱਧ ਸਮਾਂ ਲੱਗਿਆ।"],
  ["Easy to understand, even for someone who is not technical.", "समझना आसान है, उसके लिए भी जो तकनीकी नहीं है।", "ਸਮਝਣਾ ਸੌਖਾ ਹੈ, ਉਸ ਲਈ ਵੀ ਜੋ ਤਕਨੀਕੀ ਨਹੀਂ ਹੈ।"],
];
// ratings per review slot: 3 slot reviews then 3 generic (mean ≈ 4.2 over the 25 products)
const RATING_PATTERNS: number[][] = [
  [5, 5, 4, 5, 3, 4], [4, 5, 5, 4, 4, 4], [5, 4, 3, 5, 4, 5], [4, 4, 5, 3, 4, 5], [5, 5, 4, 4, 3, 4],
];
const AUTHORS = [
  "Owner, bakery, Indore", "Owner, kirana store, Jaipur", "Doctor, clinic, Pune", "Owner, salon, Lucknow", "Manager, retail chain, Hyderabad",
  "Owner, workshop, Ludhiana", "CA, tax practice, Ahmedabad", "Plant manager, packaging unit, Coimbatore", "Owner, sweet shop, Amritsar",
  "Advocate, law chambers, Chandigarh", "Owner, three-outlet store, Nagpur", "Owner, tailoring shop, Kanpur",
];

// ---------- per-product facts ----------
interface Prod {
  hl: T3[]; // facts as noun phrases, from the catalogue description
  specs: [keyof typeof LBL, T3 | string][]; // category-specific spec rows
  kind?: string;
  queries?: string[]; // overrides slot queries
}
const P: Record<string, Prod> = {
  P01: {
    hl: [["100 Mbps business fibre", "100 Mbps बिज़नेस फ़ाइबर", "100 Mbps ਬਿਜ਼ਨਸ ਫ਼ਾਈਬਰ"], ["unlimited data", "अनलिमिटेड डेटा", "ਅਨਲਿਮਿਟਡ ਡੇਟਾ"]],
    specs: [["tech", V.fibre], ["speed", "100 Mbps"], ["data", V.unlimited]], kind: "ont",
  },
  P02: {
    hl: [["300 Mbps business fibre", "300 Mbps बिज़नेस फ़ाइबर", "300 Mbps ਬਿਜ਼ਨਸ ਫ਼ਾਈਬਰ"], ["unlimited data", "अनलिमिटेड डेटा", "ਅਨਲਿਮਿਟਡ ਡੇਟਾ"], ["an optional static IP", "वैकल्पिक स्टैटिक IP", "ਵਿਕਲਪਿਕ ਸਟੈਟਿਕ IP"]],
    specs: [["tech", V.fibre], ["speed", "300 Mbps"], ["data", V.unlimited], ["staticIp", V.optional]], kind: "ont",
  },
  P03: {
    hl: [["1 Gbps business fibre", "1 Gbps बिज़नेस फ़ाइबर", "1 Gbps ਬਿਜ਼ਨਸ ਫ਼ਾਈਬਰ"], ["priority support", "प्राथमिकता वाला सपोर्ट", "ਤਰਜੀਹੀ ਸਪੋਰਟ"]],
    specs: [["tech", V.fibre], ["speed", "1 Gbps"], ["support", V.priority]], kind: "ont",
  },
  P04: {
    hl: [["5G fixed wireless broadband at 100 Mbps", "100 Mbps पर 5G फ़िक्स्ड वायरलेस ब्रॉडबैंड", "100 Mbps 'ਤੇ 5G ਫ਼ਿਕਸਡ ਵਾਇਰਲੈੱਸ ਬ੍ਰਾਡਬੈਂਡ"], ["plug-and-play setup", "प्लग-एंड-प्ले सेटअप", "ਪਲੱਗ-ਐਂਡ-ਪਲੇ ਸੈੱਟਅਪ"], ["a fit for sites without fibre", "उन साइटों के लिए उपयुक्त जहाँ फ़ाइबर नहीं है", "ਉਨ੍ਹਾਂ ਸਾਈਟਾਂ ਲਈ ਢੁਕਵਾਂ ਜਿੱਥੇ ਫ਼ਾਈਬਰ ਨਹੀਂ ਹੈ"]],
    specs: [["tech", V.fwa], ["speed", "100 Mbps"], ["setup", V.plug]],
  },
  P05: {
    hl: [["dedicated 1:1 internet at 20 Mbps", "20 Mbps पर समर्पित 1:1 इंटरनेट", "20 Mbps 'ਤੇ ਸਮਰਪਿਤ 1:1 ਇੰਟਰਨੈੱਟ"], ["a 99.5% uptime promise (SLA)", "99.5% अपटाइम वादा (SLA)", "99.5% ਅਪਟਾਈਮ ਵਾਅਦਾ (SLA)"]],
    specs: [["tech", V.dedicated], ["speed", "20 Mbps"], ["sla", "99.5%"]], kind: "ont",
  },
  P06: {
    hl: [["dedicated 1:1 internet at 100 Mbps", "100 Mbps पर समर्पित 1:1 इंटरनेट", "100 Mbps 'ਤੇ ਸਮਰਪਿਤ 1:1 ਇੰਟਰਨੈੱਟ"], ["a 99.9% uptime promise (SLA)", "99.9% अपटाइम वादा (SLA)", "99.9% ਅਪਟਾਈਮ ਵਾਅਦਾ (SLA)"]],
    specs: [["tech", V.dedicated], ["speed", "100 Mbps"], ["sla", "99.9%"]], kind: "ont",
  },
  P07: {
    hl: [["a business mobile line with 50 GB data", "50 GB डेटा वाली बिज़नेस मोबाइल लाइन", "50 GB ਡੇਟਾ ਵਾਲੀ ਬਿਜ਼ਨਸ ਮੋਬਾਈਲ ਲਾਈਨ"], ["unlimited calls", "अनलिमिटेड कॉल", "ਅਨਲਿਮਿਟਡ ਕਾਲਾਂ"]],
    specs: [["data", "50 GB"], ["calls", V.unlimited]],
  },
  P08: {
    hl: [["a business mobile line with 150 GB data", "150 GB डेटा वाली बिज़नेस मोबाइल लाइन", "150 GB ਡੇਟਾ ਵਾਲੀ ਬਿਜ਼ਨਸ ਮੋਬਾਈਲ ਲਾਈਨ"], ["roaming", "रोमिंग", "ਰੋਮਿੰਗ"], ["priority care", "प्राथमिकता वाली केयर", "ਤਰਜੀਹੀ ਕੇਅਰ"]],
    specs: [["data", "150 GB"], ["extras", ["Roaming, priority care", "रोमिंग, प्राथमिकता केयर", "ਰੋਮਿੰਗ, ਤਰਜੀਹੀ ਕੇਅਰ"]]],
  },
  P09: {
    hl: [["an automatic failover router", "ऑटोमैटिक फ़ेलओवर राउटर", "ਆਟੋਮੈਟਿਕ ਫ਼ੇਲਓਵਰ ਰਾਊਟਰ"], ["a data SIM for when the main link is down", "मुख्य लिंक बंद होने के लिए डेटा SIM", "ਮੁੱਖ ਲਿੰਕ ਬੰਦ ਹੋਣ ਲਈ ਡੇਟਾ SIM"]],
    specs: [["tech", ["4G/5G data SIM", "4G/5G डेटा SIM", "4G/5G ਡੇਟਾ SIM"]], ["extras", ["Automatic switch-over", "अपने आप स्विच-ओवर", "ਆਪਣੇ ਆਪ ਸਵਿੱਚ-ਓਵਰ"]]],
  },
  P10: {
    hl: [["central management of links across sites", "साइटों के लिंकों का केंद्रीय प्रबंधन", "ਸਾਈਟਾਂ ਦੇ ਲਿੰਕਾਂ ਦਾ ਕੇਂਦਰੀ ਪ੍ਰਬੰਧਨ"], ["app-priority routing", "ऐप-प्राथमिकता रूटिंग", "ਐਪ-ਤਰਜੀਹ ਰੂਟਿੰਗ"]],
    specs: [["features", ["Central console, app-priority routing", "केंद्रीय कंसोल, ऐप-प्राथमिकता रूटिंग", "ਕੇਂਦਰੀ ਕੰਸੋਲ, ਐਪ-ਤਰਜੀਹ ਰੂਟਿੰਗ"]]],
  },
  P11: {
    hl: [["a fixed public IP address", "स्थायी सार्वजनिक IP पता", "ਸਥਾਈ ਜਨਤਕ IP ਪਤਾ"], ["use with CCTV, servers or remote access", "CCTV, सर्वर या रिमोट एक्सेस के साथ उपयोग", "CCTV, ਸਰਵਰ ਜਾਂ ਰਿਮੋਟ ਐਕਸੈਸ ਨਾਲ ਵਰਤੋਂ"]],
    specs: [["works", ["CCTV, servers, remote access", "CCTV, सर्वर, रिमोट एक्सेस", "CCTV, ਸਰਵਰ, ਰਿਮੋਟ ਐਕਸੈਸ"]]],
  },
  P12: {
    hl: [["business phone lines over the internet", "इंटरनेट पर बिज़नेस फ़ोन लाइनें", "ਇੰਟਰਨੈੱਟ 'ਤੇ ਬਿਜ਼ਨਸ ਫ਼ੋਨ ਲਾਈਨਾਂ"], ["an automatic call menu (IVR)", "ऑटोमैटिक कॉल मेन्यू (IVR)", "ਆਟੋਮੈਟਿਕ ਕਾਲ ਮੀਨੂ (IVR)"], ["call recording", "कॉल रिकॉर्डिंग", "ਕਾਲ ਰਿਕਾਰਡਿੰਗ"]],
    specs: [["features", ["IVR menu, call recording", "IVR मेन्यू, कॉल रिकॉर्डिंग", "IVR ਮੀਨੂ, ਕਾਲ ਰਿਕਾਰਡਿੰਗ"]], ["tech", ["Calls over the internet", "इंटरनेट पर कॉल", "ਇੰਟਰਨੈੱਟ 'ਤੇ ਕਾਲਾਂ"]]],
  },
  P13: {
    hl: [["a 1800 toll-free number", "1800 टोल-फ़्री नंबर", "1800 ਟੋਲ-ਫ਼ਰੀ ਨੰਬਰ"], ["routing to your mobile or cloud telephony", "आपके मोबाइल या क्लाउड टेलीफ़ोनी पर रूटिंग", "ਤੁਹਾਡੇ ਮੋਬਾਈਲ ਜਾਂ ਕਲਾਊਡ ਟੈਲੀਫ਼ੋਨੀ 'ਤੇ ਰੂਟਿੰਗ"]],
    specs: [["works", ["Mobile or cloud telephony", "मोबाइल या क्लाउड टेलीफ़ोनी", "ਮੋਬਾਈਲ ਜਾਂ ਕਲਾਊਡ ਟੈਲੀਫ਼ੋਨੀ"]]],
  },
  P14: {
    hl: [["10,000 SMS a month", "हर महीने 10,000 SMS", "ਹਰ ਮਹੀਨੇ 10,000 SMS"], ["alerts and promotions", "अलर्ट और प्रचार", "ਅਲਰਟ ਅਤੇ ਪ੍ਰਚਾਰ"], ["assisted DLT registration", "सहायता के साथ DLT रजिस्ट्रेशन", "ਸਹਾਇਤਾ ਨਾਲ DLT ਰਜਿਸਟ੍ਰੇਸ਼ਨ"]],
    specs: [["volume", ["10,000 SMS per month", "हर महीने 10,000 SMS", "ਹਰ ਮਹੀਨੇ 10,000 SMS"]], ["setup", ["DLT registration assisted", "DLT रजिस्ट्रेशन में सहायता", "DLT ਰਜਿਸਟ੍ਰੇਸ਼ਨ ਵਿੱਚ ਸਹਾਇਤਾ"]]],
  },
  P15: {
    hl: [["a verified WhatsApp channel", "वेरिफ़ाइड WhatsApp चैनल", "ਵੈਰੀਫ਼ਾਈਡ WhatsApp ਚੈਨਲ"], ["a product catalogue", "प्रोडक्ट कैटलॉग", "ਪ੍ਰੋਡਕਟ ਕੈਟਾਲਾਗ"], ["1,000 conversations a month", "हर महीने 1,000 बातचीत", "ਹਰ ਮਹੀਨੇ 1,000 ਗੱਲਬਾਤਾਂ"]],
    specs: [["volume", ["1,000 conversations per month", "हर महीने 1,000 बातचीत", "ਹਰ ਮਹੀਨੇ 1,000 ਗੱਲਬਾਤਾਂ"]], ["features", ["Verified channel, catalogue", "वेरिफ़ाइड चैनल, कैटलॉग", "ਵੈਰੀਫ਼ਾਈਡ ਚੈਨਲ, ਕੈਟਾਲਾਗ"]]],
  },
  P16: {
    hl: [["business email on your own domain", "आपके अपने डोमेन पर बिज़नेस ईमेल", "ਤੁਹਾਡੇ ਆਪਣੇ ਡੋਮੇਨ 'ਤੇ ਬਿਜ਼ਨਸ ਈਮੇਲ"], ["documents", "दस्तावेज़", "ਦਸਤਾਵੇਜ਼"], ["video meetings", "वीडियो मीटिंग", "ਵੀਡੀਓ ਮੀਟਿੰਗਾਂ"]],
    specs: [["includes", ["Email, documents, video meetings", "ईमेल, दस्तावेज़, वीडियो मीटिंग", "ਈਮੇਲ, ਦਸਤਾਵੇਜ਼, ਵੀਡੀਓ ਮੀਟਿੰਗਾਂ"]]],
  },
  P17: {
    hl: [["automatic backup of PCs and phones", "PC और फ़ोन का ऑटोमैटिक बैकअप", "PC ਅਤੇ ਫ਼ੋਨ ਦਾ ਆਟੋਮੈਟਿਕ ਬੈਕਅੱਪ"], ["1 TB of cloud space", "1 TB क्लाउड जगह", "1 TB ਕਲਾਊਡ ਥਾਂ"]],
    specs: [["storage", "1 TB"], ["devices", ["PCs and phones", "PC और फ़ोन", "PC ਅਤੇ ਫ਼ੋਨ"]]],
  },
  P18: {
    hl: [["a domain name", "डोमेन नाम", "ਡੋਮੇਨ ਨਾਂ"], ["a 5-page website builder", "5 पेज वाला वेबसाइट बिल्डर", "5 ਪੰਨਿਆਂ ਵਾਲਾ ਵੈੱਬਸਾਈਟ ਬਿਲਡਰ"], ["hosting and SSL", "होस्टिंग और SSL", "ਹੋਸਟਿੰਗ ਅਤੇ SSL"]],
    specs: [["includes", ["Domain, 5-page builder, hosting, SSL", "डोमेन, 5 पेज बिल्डर, होस्टिंग, SSL", "ਡੋਮੇਨ, 5 ਪੰਨਿਆਂ ਦਾ ਬਿਲਡਰ, ਹੋਸਟਿੰਗ, SSL"]]],
  },
  P19: {
    hl: [["GST-ready billing", "GST के लिए तैयार बिलिंग", "GST ਲਈ ਤਿਆਰ ਬਿਲਿੰਗ"], ["inventory", "इन्वेंट्री", "ਇਨਵੈਂਟਰੀ"], ["UPI and card acceptance on a tablet", "टैबलेट पर UPI और कार्ड स्वीकार", "ਟੈਬਲੇਟ 'ਤੇ UPI ਅਤੇ ਕਾਰਡ ਸਵੀਕਾਰ"]],
    specs: [["features", ["GST billing, inventory", "GST बिलिंग, इन्वेंट्री", "GST ਬਿਲਿੰਗ, ਇਨਵੈਂਟਰੀ"]], ["payments", ["UPI, card", "UPI, कार्ड", "UPI, ਕਾਰਡ"]]],
  },
  P20: {
    hl: [["antivirus protection", "एंटीवायरस सुरक्षा", "ਐਂਟੀਵਾਇਰਸ ਸੁਰੱਖਿਆ"], ["ransomware protection", "रैनसमवेयर सुरक्षा", "ਰੈਨਸਮਵੇਅਰ ਸੁਰੱਖਿਆ"], ["cover for PCs and phones", "PC और फ़ोन के लिए कवर", "PC ਅਤੇ ਫ਼ੋਨ ਲਈ ਕਵਰ"]],
    specs: [["features", ["Antivirus, ransomware protection", "एंटीवायरस, रैनसमवेयर सुरक्षा", "ਐਂਟੀਵਾਇਰਸ, ਰੈਨਸਮਵੇਅਰ ਸੁਰੱਖਿਆ"]], ["devices", ["PCs and phones", "PC और फ़ोन", "PC ਅਤੇ ਫ਼ੋਨ"]]],
  },
  P21: {
    hl: [["a next-generation firewall at your site", "आपकी साइट पर नेक्स्ट-जेनरेशन फ़ायरवॉल", "ਤੁਹਾਡੀ ਸਾਈਟ 'ਤੇ ਨੈਕਸਟ-ਜਨਰੇਸ਼ਨ ਫ਼ਾਇਰਵਾਲ"], ["management by the Accel SOC", "Accel SOC द्वारा प्रबंधन", "Accel SOC ਵੱਲੋਂ ਪ੍ਰਬੰਧਨ"]],
    specs: [["tech", ["Next-generation firewall", "नेक्स्ट-जेनरेशन फ़ायरवॉल", "ਨੈਕਸਟ-ਜਨਰੇਸ਼ਨ ਫ਼ਾਇਰਵਾਲ"]], ["managedBy", V.soc]],
  },
  P22: {
    hl: [["a managed Wi-Fi access point", "मैनेज्ड Wi-Fi एक्सेस पॉइंट", "ਮੈਨੇਜਡ Wi-Fi ਐਕਸੈਸ ਪੁਆਇੰਟ"], ["a separate guest network for customers", "ग्राहकों के लिए अलग गेस्ट नेटवर्क", "ਗਾਹਕਾਂ ਲਈ ਵੱਖਰਾ ਗੈਸਟ ਨੈੱਟਵਰਕ"], ["content filtering", "कंटेंट फ़िल्टरिंग", "ਕੰਟੈਂਟ ਫ਼ਿਲਟਰਿੰਗ"]],
    specs: [["features", ["Guest network, content filtering", "गेस्ट नेटवर्क, कंटेंट फ़िल्टरिंग", "ਗੈਸਟ ਨੈੱਟਵਰਕ, ਕੰਟੈਂਟ ਫ਼ਿਲਟਰਿੰਗ"]]],
  },
  P23: {
    hl: [["an HD camera", "HD कैमरा", "HD ਕੈਮਰਾ"], ["30-day cloud recording", "30 दिन की क्लाउड रिकॉर्डिंग", "30 ਦਿਨ ਦੀ ਕਲਾਊਡ ਰਿਕਾਰਡਿੰਗ"], ["viewing in the mobile app", "मोबाइल ऐप में देखना", "ਮੋਬਾਈਲ ਐਪ ਵਿੱਚ ਵੇਖਣਾ"]],
    specs: [["video", "HD"], ["recording", ["30 days, in the cloud", "30 दिन, क्लाउड में", "30 ਦਿਨ, ਕਲਾਊਡ ਵਿੱਚ"]], ["view", ["Mobile app", "मोबाइल ऐप", "ਮੋਬਾਈਲ ਐਪ"]]],
  },
  P24: {
    hl: [["an IoT SIM", "IoT SIM", "IoT SIM"], ["a sensor kit", "सेंसर किट", "ਸੈਂਸਰ ਕਿੱਟ"], ["machine uptime and energy-use readings", "मशीन के चलने के समय और ऊर्जा उपयोग की रीडिंग", "ਮਸ਼ੀਨ ਦੇ ਚੱਲਣ ਦੇ ਸਮੇਂ ਅਤੇ ਊਰਜਾ ਵਰਤੋਂ ਦੀ ਰੀਡਿੰਗ"]],
    specs: [["measures", ["Machine uptime, energy use", "मशीन चलने का समय, ऊर्जा उपयोग", "ਮਸ਼ੀਨ ਚੱਲਣ ਦਾ ਸਮਾਂ, ਊਰਜਾ ਵਰਤੋਂ"]], ["connects", ["IoT SIM", "IoT SIM", "IoT SIM"]]],
  },
  P25: {
    hl: [["a GPS tracker", "GPS ट्रैकर", "GPS ਟ੍ਰੈਕਰ"], ["an IoT SIM", "IoT SIM", "IoT SIM"], ["a live dashboard", "लाइव डैशबोर्ड", "ਲਾਈਵ ਡੈਸ਼ਬੋਰਡ"]],
    specs: [["connects", ["IoT SIM", "IoT SIM", "IoT SIM"]], ["dashboard", ["Live view", "लाइव व्यू", "ਲਾਈਵ ਵਿਊ"]]],
  },
};

// ---------- composition helpers ----------
const joinList = (parts: string[], lang: Lang) =>
  parts.length > 1 ? `${parts.slice(0, -1).join(", ")} ${AND[LANGS.indexOf(lang)]} ${parts.at(-1)}` : (parts[0] ?? "");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const GSTIN_YES: T3 = ["A GSTIN is required for this product.", "इस प्रोडक्ट के लिए GSTIN ज़रूरी है।", "ਇਸ ਪ੍ਰੋਡਕਟ ਲਈ GSTIN ਜ਼ਰੂਰੀ ਹੈ।"];
const GSTIN_NO: T3 = [
  "No GSTIN is needed for this product, so you can order without one.",
  "इस प्रोडक्ट के लिए GSTIN ज़रूरी नहीं है, इसलिए आप उसके बिना भी ऑर्डर कर सकते हैं।",
  "ਇਸ ਪ੍ਰੋਡਕਟ ਲਈ GSTIN ਦੀ ਲੋੜ ਨਹੀਂ, ਇਸ ਲਈ ਤੁਸੀਂ ਉਸ ਤੋਂ ਬਿਨਾਂ ਵੀ ਆਰਡਰ ਕਰ ਸਕਦੇ ਹੋ।",
];
const NO_GSTIN_SHORT: T3 = ["No GSTIN needed", "GSTIN ज़रूरी नहीं", "GSTIN ਦੀ ਲੋੜ ਨਹੀਂ"];
const CLOSING: T3 = [
  "The price always comes from the live catalogue and our published rules, never from this page. Nothing is charged until you confirm.",
  "कीमत हमेशा लाइव कैटलॉग और हमारे प्रकाशित नियमों से आती है, इस पेज से नहीं। आपके पुष्टि करने तक कुछ नहीं कटता।",
  "ਕੀਮਤ ਹਮੇਸ਼ਾ ਲਾਈਵ ਕੈਟਾਲਾਗ ਅਤੇ ਸਾਡੇ ਪ੍ਰਕਾਸ਼ਿਤ ਨਿਯਮਾਂ ਤੋਂ ਆਉਂਦੀ ਹੈ, ਇਸ ਪੇਜ ਤੋਂ ਨਹੀਂ। ਤੁਹਾਡੇ ਪੁਸ਼ਟੀ ਕਰਨ ਤੱਕ ਕੁਝ ਨਹੀਂ ਕੱਟਿਆ ਜਾਂਦਾ।",
];
const installLine = (d: number, m: number): T3 => [
  `Installation usually takes about ${d} ${d === 1 ? "day" : "days"}. The minimum contract is ${m} ${m === 1 ? "month" : "months"}, and any setup fee is shown separately on your quote.`,
  `इंस्टॉलेशन में आम तौर पर लगभग ${d} दिन लगते हैं। न्यूनतम अनुबंध ${m} महीने का है, और सेटअप शुल्क (अगर हो) आपके कोट में अलग दिखता है।`,
  `ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਆਮ ਤੌਰ 'ਤੇ ਲਗਭਗ ${d} ਦਿਨ ਲੱਗਦੇ ਹਨ। ਘੱਟੋ-ਘੱਟ ਕਰਾਰ ${m} ਮਹੀਨਿਆਂ ਦਾ ਹੈ, ਅਤੇ ਸੈੱਟਅਪ ਫ਼ੀਸ (ਜੇ ਹੋਵੇ) ਤੁਹਾਡੇ ਕੋਟ ਵਿੱਚ ਵੱਖਰੀ ਦਿਸਦੀ ਹੈ।`,
];
const installShort = (d: number): T3 => [
  `About ${d} ${d === 1 ? "day" : "days"} to install`,
  `इंस्टॉल होने में लगभग ${d} दिन`,
  `ਇੰਸਟਾਲ ਹੋਣ ਵਿੱਚ ਲਗਭਗ ${d} ਦਿਨ`,
];

interface CatProduct {
  productId: string; category: string; productName: string; description: string; unit: string;
  minContractMonths: number; requiresGstin: boolean; typicalInstallDays: number; targetSegments: string[]; slot: string;
}

function build(p: CatProduct, index: number) {
  const slot = SLOTS[p.slot];
  const prod = P[p.productId];
  if (!slot || !prod) throw new Error(`Missing copy for ${p.productId}/${p.slot}`);
  const segs = p.targetSegments.map((s) => SEGMENT[s]).filter(Boolean);
  const locale: Record<string, unknown> = {};
  LANGS.forEach((lang, li) => {
    const hl = prod.hl.map((t) => t[li]);
    const leadTpl: T3 = [
      `${p.productName} includes ${joinList(hl, "en")}.`,
      `${p.productName} में शामिल हैं: ${joinList(hl, "hi")}।`,
      `${p.productName} ਵਿੱਚ ਸ਼ਾਮਲ ਹਨ: ${joinList(hl, "pa")}।`,
    ];
    const suits: T3 = [
      `It suits ${joinList(segs.map((s) => s[0]), "en")}.`,
      `यह ${joinList(segs.map((s) => s[1]), "hi")} के लिए ठीक है।`,
      `ਇਹ ${joinList(segs.map((s) => s[2]), "pa")} ਲਈ ਠੀਕ ਹੈ।`,
    ];
    const description = [leadTpl[li], slot.pitch[li], slot.good[li], suits[li], p.requiresGstin ? GSTIN_YES[li] : GSTIN_NO[li], installLine(p.typicalInstallDays, p.minContractMonths)[li], CLOSING[li]].join(" ");
    const highlights = [...prod.hl.map((t) => (li === 0 ? cap(t[li]) : t[li])), installShort(p.typicalInstallDays)[li], p.requiresGstin ? GSTIN_YES[li] : NO_GSTIN_SHORT[li]].slice(0, 6);
    const q = (t: T3) => t[li];
    const faqs = [
      { q: [`What is included in ${p.productName}?`, `${p.productName} में क्या शामिल है?`, `${p.productName} ਵਿੱਚ ਕੀ ਸ਼ਾਮਲ ਹੈ?`][li], a: leadTpl[li] },
      { q: q(slot.faqs[0][0]), a: q(slot.faqs[0][1]) },
      { q: q(slot.faqs[1][0]), a: q(slot.faqs[1][1]) },
      { q: ["How long does installation take, and is there a minimum contract?", "इंस्टॉलेशन में कितना समय लगता है, और क्या न्यूनतम अनुबंध है?", "ਇੰਸਟਾਲੇਸ਼ਨ ਵਿੱਚ ਕਿੰਨਾ ਸਮਾਂ ਲੱਗਦਾ ਹੈ, ਅਤੇ ਕੀ ਘੱਟੋ-ਘੱਟ ਕਰਾਰ ਹੈ?"][li], a: installLine(p.typicalInstallDays, p.minContractMonths)[li] },
      { q: ["Do I need a GSTIN?", "क्या मुझे GSTIN चाहिए?", "ਕੀ ਮੈਨੂੰ GSTIN ਚਾਹੀਦਾ ਹੈ?"][li], a: p.requiresGstin ? GSTIN_YES[li] : GSTIN_NO[li] },
    ];
    locale[lang] = { headline: [`${p.productName}: ${slot.pitch[0].split(".")[0].toLowerCase()}`, "", ""][0] && "", description, highlights, faqs };
  });
  // headlines: short, one per language
  const HEAD: Record<string, T3> = {
    broadband: ["Fast, steady internet for your business", "आपके कारोबार के लिए तेज़, स्थिर इंटरनेट", "ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਲਈ ਤੇਜ਼, ਸਥਿਰ ਇੰਟਰਨੈੱਟ"],
    mobile: ["Business mobile lines for you and your team", "आपके और आपकी टीम के लिए बिज़नेस मोबाइल लाइनें", "ਤੁਹਾਡੇ ਅਤੇ ਤੁਹਾਡੀ ਟੀਮ ਲਈ ਬਿਜ਼ਨਸ ਮੋਬਾਈਲ ਲਾਈਨਾਂ"],
    failover: ["Stay online when the main line is down", "मुख्य लाइन बंद होने पर भी ऑनलाइन रहें", "ਮੁੱਖ ਲਾਈਨ ਬੰਦ ਹੋਣ 'ਤੇ ਵੀ ਆਨਲਾਈਨ ਰਹੋ"],
    sdwan: ["One console for every site's internet", "हर साइट के इंटरनेट के लिए एक कंसोल", "ਹਰ ਸਾਈਟ ਦੇ ਇੰਟਰਨੈੱਟ ਲਈ ਇੱਕ ਕੰਸੋਲ"],
    static_ip: ["A fixed address for cameras and servers", "कैमरों और सर्वर के लिए स्थायी पता", "ਕੈਮਰਿਆਂ ਅਤੇ ਸਰਵਰ ਲਈ ਸਥਾਈ ਪਤਾ"],
    telephony: ["Business calls with a menu and recording", "मेन्यू और रिकॉर्डिंग वाली बिज़नेस कॉल", "ਮੀਨੂ ਅਤੇ ਰਿਕਾਰਡਿੰਗ ਵਾਲੀਆਂ ਬਿਜ਼ਨਸ ਕਾਲਾਂ"],
    tollfree: ["A toll-free number customers trust", "टोल-फ़्री नंबर, जिस पर ग्राहक भरोसा करें", "ਟੋਲ-ਫ਼ਰੀ ਨੰਬਰ, ਜਿਸ 'ਤੇ ਗਾਹਕ ਭਰੋਸਾ ਕਰਨ"],
    sms: ["Reach customers by SMS", "ग्राहकों तक SMS से पहुँचें", "ਗਾਹਕਾਂ ਤੱਕ SMS ਰਾਹੀਂ ਪਹੁੰਚੋ"],
    whatsapp: ["Talk to customers on WhatsApp", "ग्राहकों से WhatsApp पर बात करें", "ਗਾਹਕਾਂ ਨਾਲ WhatsApp 'ਤੇ ਗੱਲ ਕਰੋ"],
    email: ["Email on your own domain, with documents", "अपने डोमेन पर ईमेल, दस्तावेज़ों के साथ", "ਆਪਣੇ ਡੋਮੇਨ 'ਤੇ ਈਮੇਲ, ਦਸਤਾਵੇਜ਼ਾਂ ਨਾਲ"],
    backup: ["Back up your PCs and phones automatically", "अपने PC और फ़ोन का अपने आप बैकअप लें", "ਆਪਣੇ PC ਅਤੇ ਫ਼ੋਨ ਦਾ ਆਪਣੇ ਆਪ ਬੈਕਅੱਪ ਲਓ"],
    website: ["Your business online, in an afternoon", "आपका कारोबार ऑनलाइन, एक दोपहर में", "ਤੁਹਾਡਾ ਕਾਰੋਬਾਰ ਆਨਲਾਈਨ, ਇੱਕ ਦੁਪਹਿਰ ਵਿੱਚ"],
    pos: ["GST billing and payments at the counter", "काउंटर पर GST बिलिंग और भुगतान", "ਕਾਊਂਟਰ 'ਤੇ GST ਬਿਲਿੰਗ ਅਤੇ ਭੁਗਤਾਨ"],
    endpoint: ["Protect every PC and phone", "हर PC और फ़ोन की सुरक्षा करें", "ਹਰ PC ਅਤੇ ਫ਼ੋਨ ਦੀ ਸੁਰੱਖਿਆ ਕਰੋ"],
    firewall: ["A managed firewall for your site", "आपकी साइट के लिए मैनेज्ड फ़ायरवॉल", "ਤੁਹਾਡੀ ਸਾਈਟ ਲਈ ਮੈਨੇਜਡ ਫ਼ਾਇਰਵਾਲ"],
    wifi: ["Wi-Fi for staff and a safe network for guests", "स्टाफ़ के लिए Wi-Fi और मेहमानों के लिए सुरक्षित नेटवर्क", "ਸਟਾਫ਼ ਲਈ Wi-Fi ਅਤੇ ਮਹਿਮਾਨਾਂ ਲਈ ਸੁਰੱਖਿਅਤ ਨੈੱਟਵਰਕ"],
    cctv: ["See your shop from your phone", "अपनी दुकान अपने फ़ोन से देखें", "ਆਪਣੀ ਦੁਕਾਨ ਆਪਣੇ ਫ਼ੋਨ ਤੋਂ ਵੇਖੋ"],
    iot: ["Know what your machines are doing", "जानें कि आपकी मशीनें क्या कर रही हैं", "ਜਾਣੋ ਕਿ ਤੁਹਾਡੀਆਂ ਮਸ਼ੀਨਾਂ ਕੀ ਕਰ ਰਹੀਆਂ ਹਨ"],
    fleet: ["See where every vehicle is", "देखें कि हर वाहन कहाँ है", "ਵੇਖੋ ਕਿ ਹਰ ਵਾਹਨ ਕਿੱਥੇ ਹੈ"],
  };
  LANGS.forEach((lang, li) => {
    (locale[lang] as { headline: string }).headline = HEAD[p.slot][li];
  });

  const specRows: { label: Record<string, string>; value: Record<string, string> }[] = [
    { label: l3(LBL.category), value: l3(CATEGORY[p.category]) },
    ...prod.specs.map(([k, v]) => ({ label: l3(LBL[k]), value: typeof v === "string" ? { en: v, hi: v, pa: v } : l3(v) })),
    { label: l3(LBL.billedPer), value: l3(UNIT[p.unit]) },
    { label: l3(LBL.install), value: l3([`${p.typicalInstallDays} ${p.typicalInstallDays === 1 ? "day" : "days"}`, `${p.typicalInstallDays} दिन`, `${p.typicalInstallDays} ਦਿਨ`]) },
    { label: l3(LBL.contract), value: l3([`${p.minContractMonths} ${p.minContractMonths === 1 ? "month" : "months"}`, `${p.minContractMonths} महीने`, `${p.minContractMonths} ਮਹੀਨੇ`]) },
    { label: l3(LBL.gstin), value: l3(p.requiresGstin ? V.yes : V.no) },
  ];

  // 6 reviews: 3 slot-specific + 3 generic (rotating), ratings from a fixed pattern
  const pattern = RATING_PATTERNS[index % RATING_PATTERNS.length];
  const generic = [0, 1, 2].map((k) => GENERIC_REVIEWS[(index + k * 2) % GENERIC_REVIEWS.length]);
  const texts = [...slot.reviews, ...generic];
  const reviews = texts.map((t, k) => ({ author: AUTHORS[(index * 5 + k * 7) % AUTHORS.length], rating: pattern[k], text: l3(t) }));

  return {
    productId: p.productId,
    model3d: { kind: prod.kind ?? slot.kind },
    imageQueries: prod.queries ?? slot.queries,
    locale,
    specs: specRows,
    reviews,
  };
}

const outDir = path.join(__dirname, "products");
fs.mkdirSync(outDir, { recursive: true });
const words = (s: string) => s.trim().split(/\s+/).length;
let bad = 0;
(catalogue as CatProduct[]).forEach((p, i) => {
  const doc = build(p, i);
  for (const lang of LANGS) {
    const w = words((doc.locale as Record<string, { description: string }>)[lang].description);
    if (w < 120 || w > 180) {
      console.error(`${p.productId} ${lang}: description has ${w} words (need 120-180)`);
      bad++;
    }
  }
  fs.writeFileSync(path.join(outDir, `${p.productId}.json`), JSON.stringify(doc, null, 2) + "\n");
});
console.log(bad ? `${bad} description(s) out of range` : "OK: 25 files written");
process.exit(bad ? 1 : 0);
