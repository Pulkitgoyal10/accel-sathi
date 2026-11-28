import "server-only";

/**
 * Fixed answers to the essential shop questions. No model writes these, so they cannot be
 * invented. Every figure (contract months, install days, product names) is computed from the
 * catalogue; the rest describes what this app really does.
 */
import type { Product } from "@/domain/catalogue";
import type { InfoTopic } from "./scope";

type Lang = "en" | "hi" | "pa";
type Text = Record<Lang, string>;

const CATEGORY_NAMES: Record<string, Text> = {
  Connectivity: { en: "Connectivity", hi: "इंटरनेट और मोबाइल", pa: "ਇੰਟਰਨੈੱਟ ਅਤੇ ਮੋਬਾਈਲ" },
  Communication: { en: "Calling and messaging", hi: "कॉलिंग और मैसेज", pa: "ਕਾਲਿੰਗ ਅਤੇ ਸੁਨੇਹੇ" },
  "Cloud & Productivity": { en: "Cloud and office tools", hi: "क्लाउड और ऑफिस टूल", pa: "ਕਲਾਉਡ ਅਤੇ ਦਫ਼ਤਰ ਟੂਲ" },
  Security: { en: "Security", hi: "सुरक्षा", pa: "ਸੁਰੱਖਿਆ" },
  "IoT & Physical": { en: "CCTV and tracking", hi: "CCTV और ट्रैकिंग", pa: "CCTV ਅਤੇ ਟਰੈਕਿੰਗ" },
};

function range(values: number[]): string {
  const min = Math.min(...values);
  const max = Math.max(...values);
  return min === max ? `${min}` : `${min}–${max}`;
}

function catalogueList(catalogue: readonly Product[], lang: Lang): string {
  const byCategory = new Map<string, string[]>();
  for (const p of catalogue) byCategory.set(p.category, [...(byCategory.get(p.category) ?? []), p.productName]);
  return [...byCategory].map(([category, names]) => `• ${CATEGORY_NAMES[category]?.[lang] ?? category}: ${names.join(", ")}`).join("\n");
}

/** "Do you sell laptops?" asks about one thing; if no product word matched, say it is not sold. */
const ASKS_FOR_THING = /^(?!\s*what\b).*\bdo (you|u) (sell|offer|provide|have)\s+(?!(any\s+|all\s+)?(products?|services?|plans?|offers?|discounts?)\b)[\p{L}\p{N}]/iu;

export function infoReply(topic: InfoTopic, catalogue: readonly Product[], lang: Lang, question: string): string {
  const pick = (t: Text) => t[lang];
  switch (topic) {
    case "about":
      return pick({
        en: "I'm Sathi, the assistant of this shop. I can help with business internet, SIMs, calling, CCTV, email, billing and security products, prices, offers, verification (KYC) and your order. I don't answer other questions.",
        hi: "मैं साथी हूँ, इस दुकान का सहायक। मैं बिज़नेस इंटरनेट, सिम, कॉलिंग, CCTV, ईमेल, बिलिंग और सुरक्षा प्रोडक्ट, कीमत, ऑफ़र, सत्यापन (KYC) और आपके ऑर्डर में मदद करता हूँ। दूसरे सवालों के जवाब नहीं देता।",
        pa: "ਮੈਂ ਸਾਥੀ ਹਾਂ, ਇਸ ਦੁਕਾਨ ਦਾ ਸਹਾਇਕ। ਮੈਂ ਬਿਜ਼ਨਸ ਇੰਟਰਨੈੱਟ, ਸਿਮ, ਕਾਲਿੰਗ, CCTV, ਈਮੇਲ, ਬਿਲਿੰਗ ਅਤੇ ਸੁਰੱਖਿਆ ਪ੍ਰੋਡਕਟ, ਕੀਮਤ, ਆਫ਼ਰ, ਤਸਦੀਕ (KYC) ਅਤੇ ਤੁਹਾਡੇ ਆਰਡਰ ਵਿੱਚ ਮਦਦ ਕਰਦਾ ਹਾਂ। ਹੋਰ ਸਵਾਲਾਂ ਦੇ ਜਵਾਬ ਨਹੀਂ ਦਿੰਦਾ।",
      });
    case "catalogue": {
      const notSold = ASKS_FOR_THING.test(question)
        ? pick({ en: "I couldn't find that in our catalogue. ", hi: "वह हमारे कैटलॉग में नहीं मिला। ", pa: "ਉਹ ਸਾਡੇ ਕੈਟਾਲਾਗ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ। " })
        : "";
      const head = pick({
        en: `We have ${catalogue.length} business products:`,
        hi: `हमारे पास ${catalogue.length} बिज़नेस प्रोडक्ट हैं:`,
        pa: `ਸਾਡੇ ਕੋਲ ${catalogue.length} ਬਿਜ਼ਨਸ ਪ੍ਰੋਡਕਟ ਹਨ:`,
      });
      const tail = pick({
        en: "Type a product name to see its price.",
        hi: "कीमत देखने के लिए प्रोडक्ट का नाम लिखें।",
        pa: "ਕੀਮਤ ਦੇਖਣ ਲਈ ਪ੍ਰੋਡਕਟ ਦਾ ਨਾਮ ਲਿਖੋ।",
      });
      return `${notSold}${head}\n${catalogueList(catalogue, lang)}\n${tail}`;
    }
    case "payment":
      return pick({
        en: "At checkout you can choose UPI QR, UPI ID, UPI autopay or a test card. All payments in this demo are Simulated: no money moves, and no card or bank details are asked for.",
        hi: "चेकआउट पर आप UPI QR, UPI ID, UPI ऑटोपे या टेस्ट कार्ड चुन सकते हैं। इस डेमो के सारे भुगतान Simulated हैं: कोई पैसा नहीं कटता और कार्ड या बैंक की जानकारी नहीं माँगी जाती।",
        pa: "ਚੈੱਕਆਊਟ ਤੇ ਤੁਸੀਂ UPI QR, UPI ID, UPI ਆਟੋਪੇ ਜਾਂ ਟੈਸਟ ਕਾਰਡ ਚੁਣ ਸਕਦੇ ਹੋ। ਇਸ ਡੈਮੋ ਦੇ ਸਾਰੇ ਭੁਗਤਾਨ Simulated ਹਨ: ਕੋਈ ਪੈਸਾ ਨਹੀਂ ਕੱਟਦਾ ਅਤੇ ਕਾਰਡ ਜਾਂ ਬੈਂਕ ਦੀ ਜਾਣਕਾਰੀ ਨਹੀਂ ਮੰਗੀ ਜਾਂਦੀ।",
      });
    case "cancel": {
      const months = range(catalogue.map((p) => p.minContractMonths));
      return pick({
        en: `Minimum contract terms are ${months} months, depending on the product; your quote shows yours. An order that is not paid within 15 minutes is cancelled. No real money is taken in this demo, so there is nothing to refund. For anything else about cancelling, ask to talk to a person.`,
        hi: `प्रोडक्ट के हिसाब से न्यूनतम कॉन्ट्रैक्ट ${months} महीने का है; आपका कोट आपकी अवधि दिखाता है। 15 मिनट में भुगतान न हो तो ऑर्डर रद्द हो जाता है। इस डेमो में असली पैसा नहीं लिया जाता, इसलिए रिफंड की ज़रूरत नहीं। रद्द करने के बारे में और जानने के लिए सलाहकार से बात करें।`,
        pa: `ਪ੍ਰੋਡਕਟ ਮੁਤਾਬਕ ਘੱਟੋ-ਘੱਟ ਇਕਰਾਰਨਾਮਾ ${months} ਮਹੀਨੇ ਦਾ ਹੈ; ਤੁਹਾਡਾ ਕੋਟ ਤੁਹਾਡੀ ਮਿਆਦ ਦਿਖਾਉਂਦਾ ਹੈ। 15 ਮਿੰਟਾਂ ਵਿੱਚ ਭੁਗਤਾਨ ਨਾ ਹੋਵੇ ਤਾਂ ਆਰਡਰ ਰੱਦ ਹੋ ਜਾਂਦਾ ਹੈ। ਇਸ ਡੈਮੋ ਵਿੱਚ ਅਸਲੀ ਪੈਸਾ ਨਹੀਂ ਲਿਆ ਜਾਂਦਾ, ਇਸ ਲਈ ਰਿਫੰਡ ਦੀ ਲੋੜ ਨਹੀਂ। ਰੱਦ ਕਰਨ ਬਾਰੇ ਹੋਰ ਜਾਣਨ ਲਈ ਸਲਾਹਕਾਰ ਨਾਲ ਗੱਲ ਕਰੋ।`,
      });
    }
    case "privacy":
      return pick({
        en: "You can browse and get a price as a guest. We store only what you consent to: email and phone are encrypted, GSTIN is masked, document images are never stored, and extracted document fields expire after 30 days. You can export or delete your data in the Privacy Center on your account page.",
        hi: "आप बिना खाते के प्रोडक्ट और कीमत देख सकते हैं। सिर्फ़ वही सेव होता है जिसकी आप सहमति दें: ईमेल और फ़ोन एन्क्रिप्टेड, GSTIN छिपा हुआ, दस्तावेज़ की तस्वीर कभी सेव नहीं होती, और दस्तावेज़ से पढ़ी जानकारी 30 दिन में हट जाती है। खाते के Privacy Center से आप अपना डेटा डाउनलोड या डिलीट कर सकते हैं।",
        pa: "ਤੁਸੀਂ ਬਿਨਾਂ ਖਾਤੇ ਦੇ ਪ੍ਰੋਡਕਟ ਅਤੇ ਕੀਮਤ ਦੇਖ ਸਕਦੇ ਹੋ। ਸਿਰਫ਼ ਉਹੀ ਸੇਵ ਹੁੰਦਾ ਹੈ ਜਿਸ ਦੀ ਤੁਸੀਂ ਸਹਿਮਤੀ ਦਿਓ: ਈਮੇਲ ਅਤੇ ਫ਼ੋਨ ਇਨਕ੍ਰਿਪਟਡ, GSTIN ਲੁਕਿਆ ਹੋਇਆ, ਦਸਤਾਵੇਜ਼ ਦੀ ਤਸਵੀਰ ਕਦੇ ਸੇਵ ਨਹੀਂ ਹੁੰਦੀ, ਅਤੇ ਦਸਤਾਵੇਜ਼ ਤੋਂ ਪੜ੍ਹੀ ਜਾਣਕਾਰੀ 30 ਦਿਨਾਂ ਵਿੱਚ ਹਟ ਜਾਂਦੀ ਹੈ। ਖਾਤੇ ਦੇ Privacy Center ਤੋਂ ਤੁਸੀਂ ਆਪਣਾ ਡੇਟਾ ਡਾਊਨਲੋਡ ਜਾਂ ਡਿਲੀਟ ਕਰ ਸਕਦੇ ਹੋ।",
      });
    case "install_time": {
      const days = range(catalogue.map((p) => p.typicalInstallDays));
      return pick({
        en: `Usual installation is ${days} days (estimate), depending on the product. Type a product name for its figure, or ask for a plan to see the range for your bundle. Installation tracking here is Simulated.`,
        hi: `प्रोडक्ट के हिसाब से इंस्टॉलेशन आम तौर पर ${days} दिन (अनुमान) लेता है। किसी प्रोडक्ट का नाम लिखें, या प्लान पूछकर अपने बंडल का समय देखें। यहाँ इंस्टॉलेशन ट्रैकिंग Simulated है।`,
        pa: `ਪ੍ਰੋਡਕਟ ਮੁਤਾਬਕ ਇੰਸਟਾਲੇਸ਼ਨ ਆਮ ਤੌਰ ਤੇ ${days} ਦਿਨ (ਅੰਦਾਜ਼ਾ) ਲੈਂਦੀ ਹੈ। ਕਿਸੇ ਪ੍ਰੋਡਕਟ ਦਾ ਨਾਮ ਲਿਖੋ, ਜਾਂ ਪਲਾਨ ਪੁੱਛ ਕੇ ਆਪਣੇ ਬੰਡਲ ਦਾ ਸਮਾਂ ਦੇਖੋ। ਇੱਥੇ ਇੰਸਟਾਲੇਸ਼ਨ ਟਰੈਕਿੰਗ Simulated ਹੈ।`,
      });
    }
    case "account":
      return pick({
        en: "You don't need an account to see products and prices. Sign in from the Account page with a one-time code to save a quote, place an order or track it. Never type a password or a code into this chat.",
        hi: "प्रोडक्ट और कीमत देखने के लिए खाते की ज़रूरत नहीं। कोट सेव करने, ऑर्डर करने या ट्रैक करने के लिए Account पेज पर वन-टाइम कोड से साइन इन करें। इस चैट में कभी पासवर्ड या कोड न लिखें।",
        pa: "ਪ੍ਰੋਡਕਟ ਅਤੇ ਕੀਮਤ ਦੇਖਣ ਲਈ ਖਾਤੇ ਦੀ ਲੋੜ ਨਹੀਂ। ਕੋਟ ਸੇਵ ਕਰਨ, ਆਰਡਰ ਕਰਨ ਜਾਂ ਟਰੈਕ ਕਰਨ ਲਈ Account ਪੰਨੇ ਤੇ ਵਨ-ਟਾਈਮ ਕੋਡ ਨਾਲ ਸਾਈਨ ਇਨ ਕਰੋ। ਇਸ ਚੈਟ ਵਿੱਚ ਕਦੇ ਪਾਸਵਰਡ ਜਾਂ ਕੋਡ ਨਾ ਲਿਖੋ।",
      });
    case "gst_price":
      return pick({
        en: "Prices shown here are before GST.",
        hi: "यहाँ दिखाई गई कीमतों में GST शामिल नहीं है।",
        pa: "ਇੱਥੇ ਦਿਖਾਈਆਂ ਕੀਮਤਾਂ ਵਿੱਚ GST ਸ਼ਾਮਲ ਨਹੀਂ ਹੈ।",
      });
  }
}
