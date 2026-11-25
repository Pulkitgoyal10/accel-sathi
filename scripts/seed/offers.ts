import { YEARLY_DISCOUNT_PERCENT } from "../../src/domain/quote";
import { DAY_MS, type SeedConfig } from "./config";

type L3 = { en: string; hi: string; pa: string };
const t = (en: string, hi: string, pa: string): L3 => ({ en, hi, pa });

/**
 * 8 offers. Only the yearly discount is a real rule (its percentage comes from src/domain/quote.ts).
 * The rest are labelled demo: true and carry no invented numbers. Conditions are a tiny JSON DSL that
 * src/domain evaluates later; they are data here.
 */
export function buildOffers(cfg: SeedConfig) {
  const day = (d: number) => new Date(cfg.today.getTime() + d * DAY_MS);
  const base = { source: "seed" as const, validFrom: day(-30) };
  return [
    { ...base, id: "offer_yearly", demo: false, title: t(`Pay yearly and save ${YEARLY_DISCOUNT_PERCENT}%`, `सालाना भुगतान करें और ${YEARLY_DISCOUNT_PERCENT}% बचाएँ`, `ਸਾਲਾਨਾ ਭੁਗਤਾਨ ਕਰੋ ਅਤੇ ${YEARLY_DISCOUNT_PERCENT}% ਬਚਾਓ`), condition: { billing: "yearly" }, benefit: { type: "percent_off", percent: YEARLY_DISCOUNT_PERCENT }, validTo: day(365), badge: "rule" },
    { ...base, id: "offer_install_slot", demo: true, title: t("Book an installation slot this week", "इस हफ़्ते इंस्टॉलेशन स्लॉट बुक करें", "ਇਸ ਹਫ਼ਤੇ ਇੰਸਟਾਲੇਸ਼ਨ ਸਲਾਟ ਬੁੱਕ ਕਰੋ"), condition: { stage: "order_confirmed" }, benefit: { type: "priority_slot" }, validTo: day(60), badge: "demo" },
    { ...base, id: "offer_setup_waived", demo: true, title: t("Setup fee waived with Secure Wi-Fi", "Secure Wi-Fi के साथ सेटअप शुल्क माफ़", "Secure Wi-Fi ਨਾਲ ਸੈੱਟਅਪ ਫ਼ੀਸ ਮਾਫ਼"), condition: { hasProduct: "P22" }, benefit: { type: "setup_fee_waived" }, validTo: day(60), badge: "demo" },
    { ...base, id: "offer_multisite", demo: true, title: t("One bill for all your sites", "सभी साइट का एक बिल", "ਸਾਰੀਆਂ ਸਾਈਟਾਂ ਦਾ ਇੱਕ ਬਿਲ"), condition: { minSites: 2 }, benefit: { type: "single_invoice" }, validTo: day(90), badge: "demo" },
    { ...base, id: "offer_data_booster", demo: true, title: t("First-month data booster", "पहले महीने का डेटा बूस्टर", "ਪਹਿਲੇ ਮਹੀਨੇ ਦਾ ਡਾਟਾ ਬੂਸਟਰ"), condition: { hasCategory: "Connectivity" }, benefit: { type: "data_booster" }, validTo: day(45), badge: "demo" },
    { ...base, id: "offer_festive", demo: true, title: t("Festive season banner", "त्योहार सीज़न बैनर", "ਤਿਉਹਾਰ ਸੀਜ਼ਨ ਬੈਨਰ"), condition: { always: true }, benefit: { type: "banner" }, validTo: day(10), badge: "demo" },
    { ...base, id: "offer_referral", demo: true, title: t("Refer a fellow shop owner", "किसी साथी दुकानदार को बताएँ", "ਕਿਸੇ ਸਾਥੀ ਦੁਕਾਨਦਾਰ ਨੂੰ ਦੱਸੋ"), condition: { stage: "live" }, benefit: { type: "referral" }, validTo: day(120), badge: "demo" },
    { ...base, id: "offer_kyc_today", demo: true, title: t("Complete KYC today to keep your slot", "अपना स्लॉट रखने के लिए आज ही KYC पूरा करें", "ਆਪਣਾ ਸਲਾਟ ਰੱਖਣ ਲਈ ਅੱਜ ਹੀ KYC ਪੂਰਾ ਕਰੋ"), condition: { kycStatus: "incomplete" }, benefit: { type: "nudge" }, validTo: day(30), badge: "demo" },
  ];
}
