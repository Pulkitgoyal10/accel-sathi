/**
 * 20 notification templates, each in en / hi / pa. Hindi and Punjabi are listed in docs/I18N_REVIEW.md for review.
 * The seed writes them to Mongo notification_templates; the app also falls back to this copy.
 */
type Tx = [title: string, body: string];
interface Tpl {
  id: string;
  variables: string[];
  en: Tx;
  hi: Tx;
  pa: Tx;
}

const TEMPLATES: Tpl[] = [
  { id: "order_placed", variables: ["orderId"], en: ["Order placed", "We have your order {orderId}. Complete payment to confirm it."], hi: ["ऑर्डर मिल गया", "हमें आपका ऑर्डर {orderId} मिल गया है। पुष्टि के लिए भुगतान पूरा करें।"], pa: ["ਆਰਡਰ ਮਿਲ ਗਿਆ", "ਸਾਨੂੰ ਤੁਹਾਡਾ ਆਰਡਰ {orderId} ਮਿਲ ਗਿਆ ਹੈ। ਪੁਸ਼ਟੀ ਲਈ ਭੁਗਤਾਨ ਪੂਰਾ ਕਰੋ।"] },
  { id: "payment_received", variables: ["orderId"], en: ["Payment received", "Thank you. Payment for order {orderId} is confirmed."], hi: ["भुगतान मिल गया", "धन्यवाद। ऑर्डर {orderId} का भुगतान पक्का हो गया है।"], pa: ["ਭੁਗਤਾਨ ਮਿਲ ਗਿਆ", "ਧੰਨਵਾਦ। ਆਰਡਰ {orderId} ਦਾ ਭੁਗਤਾਨ ਪੱਕਾ ਹੋ ਗਿਆ ਹੈ।"] },
  { id: "payment_failed", variables: ["orderId"], en: ["Payment failed", "Your payment for order {orderId} did not go through. Retry to keep your slot."], hi: ["भुगतान नहीं हो पाया", "ऑर्डर {orderId} का भुगतान नहीं हो पाया। अपना स्लॉट रखने के लिए दोबारा कोशिश करें।"], pa: ["ਭੁਗਤਾਨ ਨਹੀਂ ਹੋ ਸਕਿਆ", "ਆਰਡਰ {orderId} ਦਾ ਭੁਗਤਾਨ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਆਪਣਾ ਸਲਾਟ ਰੱਖਣ ਲਈ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।"] },
  { id: "docs_verified", variables: ["orderId"], en: ["Documents verified", "Your business documents for order {orderId} are verified."], hi: ["दस्तावेज़ सत्यापित", "ऑर्डर {orderId} के आपके कारोबारी दस्तावेज़ सत्यापित हो गए हैं।"], pa: ["ਦਸਤਾਵੇਜ਼ ਤਸਦੀਕ ਹੋਏ", "ਆਰਡਰ {orderId} ਦੇ ਤੁਹਾਡੇ ਕਾਰੋਬਾਰੀ ਦਸਤਾਵੇਜ਼ ਤਸਦੀਕ ਹੋ ਗਏ ਹਨ।"] },
  { id: "install_booked", variables: ["orderId", "date"], en: ["Installation booked", "Your installation for order {orderId} is booked for {date} (simulated)."], hi: ["इंस्टॉलेशन बुक हो गया", "ऑर्डर {orderId} का इंस्टॉलेशन {date} के लिए बुक हो गया है (सिम्युलेटेड)।"], pa: ["ਇੰਸਟਾਲੇਸ਼ਨ ਬੁੱਕ ਹੋ ਗਈ", "ਆਰਡਰ {orderId} ਦੀ ਇੰਸਟਾਲੇਸ਼ਨ {date} ਲਈ ਬੁੱਕ ਹੋ ਗਈ ਹੈ (ਸਿਮੂਲੇਟਿਡ)।"] },
  { id: "line_live", variables: ["orderId"], en: ["Your connection is live", "Order {orderId} is live. Welcome aboard (simulated)."], hi: ["आपका कनेक्शन चालू है", "ऑर्डर {orderId} चालू हो गया है। स्वागत है (सिम्युलेटेड)।"], pa: ["ਤੁਹਾਡਾ ਕਨੈਕਸ਼ਨ ਚਾਲੂ ਹੈ", "ਆਰਡਰ {orderId} ਚਾਲੂ ਹੋ ਗਿਆ ਹੈ। ਜੀ ਆਇਆਂ ਨੂੰ (ਸਿਮੂਲੇਟਿਡ)।"] },
  { id: "order_cancelled", variables: ["orderId"], en: ["Order cancelled", "Order {orderId} was cancelled."], hi: ["ऑर्डर रद्द", "ऑर्डर {orderId} रद्द कर दिया गया है।"], pa: ["ਆਰਡਰ ਰੱਦ", "ਆਰਡਰ {orderId} ਰੱਦ ਕਰ ਦਿੱਤਾ ਗਿਆ ਹੈ।"] },
  { id: "quote_saved", variables: [], en: ["Quote saved", "Your quote is saved. We re-check the price whenever you open it."], hi: ["कोट सेव हो गया", "आपका कोट सेव हो गया है। आप जब भी खोलेंगे, हम कीमत दोबारा जाँचेंगे।"], pa: ["ਕੋਟ ਸੇਵ ਹੋ ਗਿਆ", "ਤੁਹਾਡਾ ਕੋਟ ਸੇਵ ਹੋ ਗਿਆ ਹੈ। ਜਦੋਂ ਵੀ ਤੁਸੀਂ ਖੋਲ੍ਹੋਗੇ, ਅਸੀਂ ਕੀਮਤ ਦੁਬਾਰਾ ਜਾਂਚਾਂਗੇ।"] },
  { id: "quote_expiring", variables: ["date"], en: ["Quote expiring soon", "Your saved quote expires on {date}. Review it before then."], hi: ["कोट जल्द समाप्त होगा", "आपका सेव किया कोट {date} को समाप्त होगा। उससे पहले देख लें।"], pa: ["ਕੋਟ ਜਲਦੀ ਖ਼ਤਮ ਹੋਵੇਗਾ", "ਤੁਹਾਡਾ ਸੇਵ ਕੀਤਾ ਕੋਟ {date} ਨੂੰ ਖ਼ਤਮ ਹੋਵੇਗਾ। ਉਸ ਤੋਂ ਪਹਿਲਾਂ ਵੇਖ ਲਓ।"] },
  { id: "kyc_needs_review", variables: ["reason"], en: ["We need one more check", "Your documents need a quick human check: {reason}."], hi: ["एक और जाँच ज़रूरी है", "आपके दस्तावेज़ों की एक छोटी मानवीय जाँच ज़रूरी है: {reason}।"], pa: ["ਇੱਕ ਹੋਰ ਜਾਂਚ ਦੀ ਲੋੜ ਹੈ", "ਤੁਹਾਡੇ ਦਸਤਾਵੇਜ਼ਾਂ ਦੀ ਇੱਕ ਛੋਟੀ ਮਨੁੱਖੀ ਜਾਂਚ ਦੀ ਲੋੜ ਹੈ: {reason}।"] },
  { id: "kyc_passed", variables: [], en: ["KYC complete", "Your business KYC is complete."], hi: ["KYC पूरा", "आपका कारोबारी KYC पूरा हो गया है।"], pa: ["KYC ਪੂਰਾ", "ਤੁਹਾਡਾ ਕਾਰੋਬਾਰੀ KYC ਪੂਰਾ ਹੋ ਗਿਆ ਹੈ।"] },
  { id: "kyc_failed", variables: ["reason"], en: ["KYC could not be completed", "We could not complete KYC: {reason}. You can try again with other documents."], hi: ["KYC पूरा नहीं हो सका", "हम KYC पूरा नहीं कर सके: {reason}। आप दूसरे दस्तावेज़ों के साथ फिर कोशिश कर सकते हैं।"], pa: ["KYC ਪੂਰਾ ਨਹੀਂ ਹੋ ਸਕਿਆ", "ਅਸੀਂ KYC ਪੂਰਾ ਨਹੀਂ ਕਰ ਸਕੇ: {reason}। ਤੁਸੀਂ ਹੋਰ ਦਸਤਾਵੇਜ਼ਾਂ ਨਾਲ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰ ਸਕਦੇ ਹੋ।"] },
  { id: "handoff_opened", variables: [], en: ["A person will help you", "We passed your request to our team. Someone will contact you."], hi: ["एक व्यक्ति आपकी मदद करेगा", "हमने आपका अनुरोध अपनी टीम को दे दिया है। कोई आपसे संपर्क करेगा।"], pa: ["ਇੱਕ ਵਿਅਕਤੀ ਤੁਹਾਡੀ ਮਦਦ ਕਰੇਗਾ", "ਅਸੀਂ ਤੁਹਾਡੀ ਬੇਨਤੀ ਆਪਣੀ ਟੀਮ ਨੂੰ ਦੇ ਦਿੱਤੀ ਹੈ। ਕੋਈ ਤੁਹਾਡੇ ਨਾਲ ਸੰਪਰਕ ਕਰੇਗਾ।"] },
  { id: "handoff_closed", variables: [], en: ["Request closed", "Your request is closed. Reply here if you need more help."], hi: ["अनुरोध बंद", "आपका अनुरोध बंद हो गया है। और मदद चाहिए तो यहीं जवाब दें।"], pa: ["ਬੇਨਤੀ ਬੰਦ", "ਤੁਹਾਡੀ ਬੇਨਤੀ ਬੰਦ ਹੋ ਗਈ ਹੈ। ਹੋਰ ਮਦਦ ਚਾਹੀਦੀ ਹੋਵੇ ਤਾਂ ਇੱਥੇ ਜਵਾਬ ਦਿਓ।"] },
  { id: "offer_yearly", variables: ["percent"], en: ["Pay yearly, save {percent}%", "Switch to yearly billing and save {percent}% on your plan."], hi: ["सालाना भुगतान करें, {percent}% बचाएँ", "सालाना बिलिंग चुनें और अपने प्लान पर {percent}% बचाएँ।"], pa: ["ਸਾਲਾਨਾ ਭੁਗਤਾਨ ਕਰੋ, {percent}% ਬਚਾਓ", "ਸਾਲਾਨਾ ਬਿਲਿੰਗ ਚੁਣੋ ਅਤੇ ਆਪਣੇ ਪਲਾਨ 'ਤੇ {percent}% ਬਚਾਓ।"] },
  { id: "account_saved", variables: [], en: ["Save your progress", "Create an account to keep your quote and track your order. It is optional."], hi: ["अपनी प्रगति सेव करें", "अपना कोट रखने और ऑर्डर ट्रैक करने के लिए खाता बनाएँ। यह वैकल्पिक है।"], pa: ["ਆਪਣੀ ਪ੍ਰਗਤੀ ਸੇਵ ਕਰੋ", "ਆਪਣਾ ਕੋਟ ਰੱਖਣ ਅਤੇ ਆਰਡਰ ਟ੍ਰੈਕ ਕਰਨ ਲਈ ਖਾਤਾ ਬਣਾਓ। ਇਹ ਵਿਕਲਪਿਕ ਹੈ।"] },
  { id: "consent_updated", variables: ["purpose"], en: ["Consent updated", "Your choice for {purpose} is saved. You can change it any time."], hi: ["सहमति अपडेट हुई", "{purpose} के लिए आपकी पसंद सेव हो गई है। आप इसे कभी भी बदल सकते हैं।"], pa: ["ਸਹਿਮਤੀ ਅੱਪਡੇਟ ਹੋਈ", "{purpose} ਲਈ ਤੁਹਾਡੀ ਚੋਣ ਸੇਵ ਹੋ ਗਈ ਹੈ। ਤੁਸੀਂ ਇਸਨੂੰ ਕਦੇ ਵੀ ਬਦਲ ਸਕਦੇ ਹੋ।"] },
  { id: "export_ready", variables: [], en: ["Your data export is ready", "Your data export is ready to download."], hi: ["आपका डेटा एक्सपोर्ट तैयार है", "आपका डेटा एक्सपोर्ट डाउनलोड के लिए तैयार है।"], pa: ["ਤੁਹਾਡਾ ਡਾਟਾ ਐਕਸਪੋਰਟ ਤਿਆਰ ਹੈ", "ਤੁਹਾਡਾ ਡਾਟਾ ਐਕਸਪੋਰਟ ਡਾਊਨਲੋਡ ਲਈ ਤਿਆਰ ਹੈ।"] },
  { id: "welcome", variables: [], en: ["Welcome to Accel Sathi", "Your account is ready. Everything you saved is under your control."], hi: ["Accel Sathi में स्वागत है", "आपका खाता तैयार है। आपने जो कुछ सेव किया है वह आपके नियंत्रण में है।"], pa: ["Accel Sathi ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ", "ਤੁਹਾਡਾ ਖਾਤਾ ਤਿਆਰ ਹੈ। ਤੁਹਾਡੇ ਵੱਲੋਂ ਸੇਵ ਕੀਤਾ ਸਭ ਕੁਝ ਤੁਹਾਡੇ ਕੰਟਰੋਲ ਵਿੱਚ ਹੈ।"] },
  { id: "deletion_done", variables: [], en: ["Your data was deleted", "Your account and saved data have been deleted."], hi: ["आपका डेटा हटा दिया गया", "आपका खाता और सेव किया डेटा हटा दिया गया है।"], pa: ["ਤੁਹਾਡਾ ਡਾਟਾ ਹਟਾ ਦਿੱਤਾ ਗਿਆ", "ਤੁਹਾਡਾ ਖਾਤਾ ਅਤੇ ਸੇਵ ਕੀਤਾ ਡਾਟਾ ਹਟਾ ਦਿੱਤਾ ਗਿਆ ਹੈ।"] },
];

export function buildTemplates() {
  return TEMPLATES.map((t) => ({
    id: t.id,
    texts: {
      en: { title: t.en[0], body: t.en[1] },
      hi: { title: t.hi[0], body: t.hi[1] },
      pa: { title: t.pa[0], body: t.pa[1] },
    },
    variables: t.variables,
    source: "seed" as const,
  }));
}
