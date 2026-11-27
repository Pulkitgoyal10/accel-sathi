"use client";

import React, { useState, useEffect, useRef } from "react";
import { AgentShopChat } from "@/components/whatsapp/AgentShopChat";
import Image from "next/image";
import {
  Send,
  Paperclip,
  CheckCheck,
  Package,
  PhoneCall,
  Clock,
  Zap,
  CreditCard,
  FileCheck,
  RotateCcw
} from "lucide-react";
import { Pill } from "@/components/ui/Pill";
import { useLocale } from "@/context/LocaleContext";
import type { BundleResult, BundleItem } from "@/domain/bundle";
import type { TrackerTimeline } from "@/domain/tracker";
import { postOrder } from "@/lib/orderKey";

// Specimen applicants for WhatsApp document attachment simulation
const SPECIMEN_APPLICANTS = [
  { id: "K03", name: "Ganesh Woodcraft", tag: "Clean / Valid" },
  { id: "K01", name: "Modern Retail Hub", tag: "Cancelled GST" },
  { id: "K07", name: "Neelgiri Clinic", tag: "Name Diff" },
  { id: "K08", name: "Green Leaf Organics", tag: "Clean / Valid" },
];

interface QuotePayload {
  bundle: BundleResult;
  monthlyTotal: number;
  setupFee: number;
  contractMonths: number;
}

interface KycResultPayload {
  applicantId: string;
  overallStatus: string;
  statusPill: string;
  documentChecks: Array<{
    docType: string;
    label?: Record<string, string>;
    status: string;
    reason: Record<string, string>;
  }>;
}

interface OrderPayload {
  orderId: string;
  orderToken: string;
  tracker: TrackerTimeline;
}

interface UpiPayload {
  monthlyAmount: number;
  setupFee: number;
}

interface AttachmentPayload {
  applicantId: string;
}

type ChatPayload = QuotePayload | KycResultPayload | OrderPayload | UpiPayload | AttachmentPayload;

interface ChatMessage {
  id: string;
  sender: "sathi" | "user";
  text?: string;
  timestamp: string;
  type?: "text" | "quick_replies" | "quote" | "kyc_specimens" | "kyc_attachments" | "kyc_result" | "upi_mandate" | "tracker";
  options?: Array<{ label: string; value: string }>;
  payload?: ChatPayload;
}

function GuidedChat() {
  const { locale, setLocale } = useLocale();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState<string>("");
  const [flowStage, setFlowStage] = useState<string>("init");
  const [userProfile, setUserProfile] = useState<{
    language: string;
    hasGstin: boolean;
    gstin?: string;
    tradeName?: string;
    businessType?: string;
    employeeCount?: number;
    numSites?: number;
    needsCategories?: string[];
  }>({
    language: locale,
    hasGstin: false,
  });

  const [quoteResult, setQuoteResult] = useState<{
    bundle: BundleResult;
    /** Signed quote from /api/advisor; /api/order recomputes the price from it. */
    quoteToken?: string;
    monthlyTotalInr: number;
    oneTimeSetupInr: number;
    maxContractMonths: number;
    ruleReasons: string[];
  } | null>(null);

  const [consentToken, setConsentToken] = useState<string>("");

  // Demo speed and callback in WhatsApp tracker
  const [demoSpeedActive, setDemoSpeedActive] = useState<boolean>(false);
  const [activeTrackerMilestone, setActiveTrackerMilestone] = useState<number>(0);
  const [callbackRequested, setCallbackRequested] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  function getCurrentTime(): string {
    const d = new Date();
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  // Document title
  useEffect(() => {
    document.title = "WhatsApp Sathi · Accel Sathi";
  }, []);

  // Auto-scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Demo speed milestone timer
  useEffect(() => {
    if (!demoSpeedActive) return;
    const interval = setInterval(() => {
      setActiveTrackerMilestone((prev) => {
        if (prev >= 3) {
          setDemoSpeedActive(false);
          return 3;
        }
        return prev + 1;
      });
    }, 2400);
    return () => clearInterval(interval);
  }, [demoSpeedActive]);

  // Initialize conversation: Language selection first!
  useEffect(() => {
    if (messages.length === 0) {
      setMessages([
        {
          id: "m_welcome",
          sender: "sathi",
          text: "🙏 Namaste! Welcome to Accel Sathi Business. Please choose your language to begin / शुरू करने के लिए भाषा चुनें:",
          timestamp: getCurrentTime(),
          type: "quick_replies",
          options: [
            { label: "English", value: "lang_en" },
            { label: "हिन्दी", value: "lang_hi" },
            { label: "ਪੰਜਾਬੀ", value: "lang_pa" }
          ]
        }
      ]);
      setFlowStage("awaiting_language");
    }
  }, [messages.length]);

  // Handle Quick Reply clicks
  async function handleOptionSelect(option: { label: string; value: string }) {
    // 1. Add user message
    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: "user",
      text: option.label,
      timestamp: getCurrentTime(),
      type: "text"
    };

    setMessages((prev) => [...prev, userMsg]);

    // 2. State Machine Transitions
    if (flowStage === "awaiting_language") {
      const selectedLang = option.value.replace("lang_", "") as "en" | "hi" | "pa";
      setLocale(selectedLang);
      setUserProfile((p) => ({ ...p, language: selectedLang }));

      setTimeout(() => {
        const welcomeText =
          selectedLang === "hi"
            ? "नमस्ते! मैं आपके व्यापार के लिए पारदर्शी टेलीकॉम और इंटरनेट बंडल खोजने में मदद करूंगा। क्या आपके पास जीएसटी (GSTIN) नंबर है?"
            : selectedLang === "pa"
            ? "ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ਤੁਹਾਡੇ ਕਾਰੋਬਾਰ ਲਈ ਸਹੀ ਟੈਲੀਕਾਮ ਬੰਡਲ ਲੱਭਣ ਵਿੱਚ ਮਦਦ ਕਰਾਂਗਾ। ਕੀ ਤੁਹਾਡੇ ਕੋਲ ਜੀਐਸਟੀ ਨੰਬਰ (GSTIN) ਹੈ?"
            : "Welcome! I will help you find the best transparent telecom & broadband bundle for your business. Do you have a GSTIN number?";

        setMessages((prev) => [
          ...prev,
          {
            id: `s_${Date.now()}`,
            sender: "sathi",
            text: welcomeText,
            timestamp: getCurrentTime(),
            type: "quick_replies",
            options: [
              { label: "Verify 03PJNXS4821G1ZB (Saffron Bakers)", value: "gstin_yes" },
              { label: "I don't have a GSTIN (Skip)", value: "gstin_skip" }
            ]
          }
        ]);
        setFlowStage("awaiting_gstin");
      }, 500);
      return;
    }

    if (flowStage === "awaiting_gstin") {
      const hasGst = option.value === "gstin_yes";
      setUserProfile((p) => ({
        ...p,
        hasGstin: hasGst,
        gstin: hasGst ? "03PJNXS4821G1ZB" : undefined,
        tradeName: hasGst ? "Saffron Bakers" : "My Business"
      }));

      setTimeout(() => {
        const confirmText = hasGst
          ? "✅ GSTIN 03PJNXS4821G1ZB verified in mock registry for 'Saffron Bakers' (Tier 2, Active).\n\nWhat type of business do you run?"
          : "👍 No problem! 15 out of 25 products require no GSTIN, so you are not blocked.\n\nWhat type of business do you run?";

        setMessages((prev) => [
          ...prev,
          {
            id: `s_${Date.now()}`,
            sender: "sathi",
            text: confirmText,
            timestamp: getCurrentTime(),
            type: "quick_replies",
            options: [
              { label: "🏪 Shop / Retail", value: "btype_micro" },
              { label: "🏥 Clinic / Medical", value: "btype_prof" },
              { label: "🏢 Office / Service", value: "btype_office" },
              { label: "🍽️ Restaurant / Food", value: "btype_cafe" }
            ]
          }
        ]);
        setFlowStage("awaiting_business_type");
      }, 600);
      return;
    }

    if (flowStage === "awaiting_business_type") {
      const btype = option.value.replace("btype_", "");
      setUserProfile((p) => ({ ...p, businessType: btype }));

      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `s_${Date.now()}`,
            sender: "sathi",
            text: "How many staff members work at your location?",
            timestamp: getCurrentTime(),
            type: "quick_replies",
            options: [
              { label: "1–2 staff", value: "emp_2" },
              { label: "3–10 staff", value: "emp_5" },
              { label: "11–25 staff", value: "emp_15" },
              { label: "26+ staff", value: "emp_30" }
            ]
          }
        ]);
        setFlowStage("awaiting_staff");
      }, 500);
      return;
    }

    if (flowStage === "awaiting_staff") {
      const emp = parseInt(option.value.replace("emp_", ""), 10);
      setUserProfile((p) => ({ ...p, employeeCount: emp }));

      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `s_${Date.now()}`,
            sender: "sathi",
            text: "How many business sites need connectivity?",
            timestamp: getCurrentTime(),
            type: "quick_replies",
            options: [
              { label: "Single location (1 site)", value: "sites_1" },
              { label: "Multiple locations (2–5 sites)", value: "sites_3" }
            ]
          }
        ]);
        setFlowStage("awaiting_sites");
      }, 500);
      return;
    }

    if (flowStage === "awaiting_sites") {
      const sites = parseInt(option.value.replace("sites_", ""), 10);
      setUserProfile((p) => ({ ...p, numSites: sites }));

      setTimeout(() => {
        setMessages((prev) => [
          ...prev,
          {
            id: `s_${Date.now()}`,
            sender: "sathi",
            text: "What digital services does your business need?",
            timestamp: getCurrentTime(),
            type: "quick_replies",
            options: [
              { label: "Broadband Wi-Fi only", value: "need_connectivity" },
              { label: "Wi-Fi + CCTV Cloud Security", value: "need_security" },
              { label: "Wi-Fi + Business Phone Lines", value: "need_voice" },
              { label: "Complete Bundle (Wi-Fi + Static IP + Backup)", value: "need_all" }
            ]
          }
        ]);
        setFlowStage("awaiting_needs");
      }, 500);
      return;
    }

    if (flowStage === "awaiting_needs") {
      // Calculate transparent quote via same /api/advisor and /api/quote routes
      const needVal = option.value;
      const needs = needVal === "need_all"
        ? ["connectivity", "security", "voice"]
        : needVal === "need_security"
        ? ["connectivity", "security"]
        : needVal === "need_voice"
        ? ["connectivity", "voice"]
        : ["connectivity"];

      setUserProfile((p) => ({ ...p, needsCategories: needs }));

      // Show calculating message
      setMessages((prev) => [
        ...prev,
        {
          id: `s_calc_${Date.now()}`,
          sender: "sathi",
          text: "🔍 Consulting domain catalogue and calculating your transparent quote...",
          timestamp: getCurrentTime(),
          type: "text"
        }
      ]);

      try {
        const advisorRes = await fetch("/api/advisor", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userText: `Business ${userProfile.businessType || "micro"} with ${userProfile.employeeCount || 2} staff and ${userProfile.numSites || 1} sites`,
            buttonAnswers: {
              businessType: userProfile.businessType || "micro",
              segment: userProfile.hasGstin ? "prof" : "micro",
              employeeCount: userProfile.employeeCount || 2,
              numSites: userProfile.numSites || 1,
              needsCategories: needs,
              currentSetup: "none"
            },
            gstinContext: userProfile.hasGstin
              ? { hasGstin: true, gstin: userProfile.gstin, tradeName: userProfile.tradeName, cityTier: 2, status: "Active" }
              : { hasGstin: false },
            language: userProfile.language || "en"
          })
        });

        const advisorData = await advisorRes.json();
        const bundle = advisorData.bundle as BundleResult;

        setQuoteResult({
          bundle,
          quoteToken: typeof advisorData.quoteToken === "string" ? advisorData.quoteToken : undefined,
          monthlyTotalInr: bundle.monthlyTotalInr,
          oneTimeSetupInr: bundle.oneTimeSetupInr,
          maxContractMonths: bundle.maxContractMonths,
          ruleReasons: bundle.items.map((i) => i.reason)
        });

        // Request DPDP Consent token automatically
        const consentRes = await fetch("/api/consent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            purposes: ["advisor", "kyc", "order_tracking"],
            checkboxes: { advisor: true, kyc: true, order_tracking: true },
            language: userProfile.language || "en"
          })
        });
        const consentData = await consentRes.json();
        if (consentData.consentToken) {
          setConsentToken(consentData.consentToken);
        }

        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              id: `s_quote_${Date.now()}`,
              sender: "sathi",
              timestamp: getCurrentTime(),
              type: "quote",
              payload: {
                bundle,
                monthlyTotal: bundle.monthlyTotalInr,
                setupFee: bundle.oneTimeSetupInr,
                contractMonths: bundle.maxContractMonths
              }
            },
            {
              id: `s_kyc_prompt_${Date.now()}`,
              sender: "sathi",
              text: "To proceed, please share your business documents for Smart KYC. Choose a specimen applicant to simulate document verification:",
              timestamp: getCurrentTime(),
              type: "kyc_specimens",
              options: SPECIMEN_APPLICANTS.map((app) => ({
                label: `${app.id} · ${app.name} (${app.tag})`,
                value: app.id
              }))
            }
          ]);
          setFlowStage("awaiting_specimen");
        }, 800);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `s_err_${Date.now()}`,
            sender: "sathi",
            text: "Network error calculating quote. Please try again.",
            timestamp: getCurrentTime(),
            type: "text"
          }
        ]);
      }
      return;
    }

    if (flowStage === "awaiting_specimen") {
      const applicantId = option.value;

      // 1. Simulate user uploading 4 specimen document thumbnails
      setMessages((prev) => [
        ...prev,
        {
          id: `u_docs_${Date.now()}`,
          sender: "user",
          timestamp: getCurrentTime(),
          type: "kyc_attachments",
          payload: { applicantId }
        },
        {
          id: `s_reading_${Date.now()}`,
          sender: "sathi",
          text: `📄 Received 4 document images for ${applicantId}. Running OCR scanning & registry validation...`,
          timestamp: getCurrentTime(),
          type: "text"
        }
      ]);

      // 2. Call /api/kyc/evaluate
      try {
        const kycRes = await fetch("/api/kyc/evaluate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            applicantId,
            bundleRequiresUdyam: false
          })
        });

        const kycData = await kycRes.json();

        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              id: `s_kyc_res_${Date.now()}`,
              sender: "sathi",
              timestamp: getCurrentTime(),
              type: "kyc_result",
              payload: kycData
            },
            {
              id: `s_upi_prompt_${Date.now()}`,
              sender: "sathi",
              text: "Before finalizing your order, please review your simulated UPI AutoPay mandate. Zero deduction today; charges start only after line is active.",
              timestamp: getCurrentTime(),
              type: "upi_mandate",
              payload: {
                monthlyAmount: quoteResult?.monthlyTotalInr || 1099,
                setupFee: quoteResult?.oneTimeSetupInr || 0
              }
            }
          ]);
          setFlowStage("awaiting_order_auth");
        }, 1200);
      } catch {
        setMessages((prev) => [
          ...prev,
          {
            id: `s_kyc_err_${Date.now()}`,
            sender: "sathi",
            text: "Error during document evaluation. Please retry.",
            timestamp: getCurrentTime(),
            type: "text"
          }
        ]);
      }
      return;
    }

    if (flowStage === "awaiting_order_auth") {
      if (option.value === "auth_order") {
        // Place order via /api/order
        setMessages((prev) => [
          ...prev,
          {
            id: `s_placing_${Date.now()}`,
            sender: "sathi",
            text: "🔐 Registering cryptographic order token under DPDP Act 2023...",
            timestamp: getCurrentTime(),
            type: "text"
          }
        ]);

        try {
          // Tokens and enums only: the server recomputes the price from the signed quote.
          const { json: orderJson } = await postOrder<OrderPayload>({
            consentToken: consentToken || "mock-token",
            quoteToken: quoteResult?.quoteToken ?? "",
            yearly: false,
            segment: userProfile.hasGstin ? "prof" : "micro",
          });

          setTimeout(() => {
            setMessages((prev) => [
              ...prev,
              {
                id: `s_tracker_${Date.now()}`,
                sender: "sathi",
                timestamp: getCurrentTime(),
                type: "tracker",
                payload: orderJson
              }
            ]);
            setFlowStage("order_complete");
          }, 1000);
        } catch {
          setMessages((prev) => [
            ...prev,
            {
              id: `s_order_err_${Date.now()}`,
              sender: "sathi",
              text: "Could not place order. Please retry.",
              timestamp: getCurrentTime(),
              type: "text"
            }
          ]);
        }
      }
    }
  }

  // Handle Free-Text Send
  function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!inputText.trim()) return;

    const userText = inputText.trim();
    setInputText("");

    setMessages((prev) => [
      ...prev,
      {
        id: `u_${Date.now()}`,
        sender: "user",
        text: userText,
        timestamp: getCurrentTime(),
        type: "text"
      }
    ]);

    // Simple natural response
    setTimeout(() => {
      setMessages((prev) => [
        ...prev,
        {
          id: `s_echo_${Date.now()}`,
          sender: "sathi",
          text: `Got it! Please tap one of the quick options above to continue your setup seamlessly.`,
          timestamp: getCurrentTime(),
          type: "text"
        }
      ]);
    }, 400);
  }

  // Handle 1-Tap Callback in WhatsApp
  async function handleWhatsAppCallback() {
    try {
      await fetch("/api/handoff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lang: locale,
          reason: "WhatsApp Journey Callback Request"
        })
      });
      setCallbackRequested(true);
    } catch {}
  }

  function resetJourney() {
    setMessages([]);
    setFlowStage("init");
    setQuoteResult(null);
    setDemoSpeedActive(false);
    setActiveTrackerMilestone(0);
    setCallbackRequested(false);
  }

  return (
    <div className="w-full min-h-[100dvh] bg-[#F4F5F8] flex flex-col items-center justify-center p-0 sm:p-4">
      {/* Outer Phone Shell (Desktop Frame / Mobile Full Screen) */}
      <div className="w-full sm:max-w-[420px] h-[100dvh] sm:h-[840px] bg-[#ECE5DD] sm:rounded-[40px] sm:border-[10px] sm:border-slate-800 sm:shadow-2xl flex flex-col overflow-hidden relative">
        {/* Desktop Speaker Notch */}
        <div className="hidden sm:block absolute top-0 left-1/2 -translate-x-1/2 w-32 h-4 bg-slate-800 rounded-b-xl z-30" />

        {/* WhatsApp Top Header Bar */}
        <div className="bg-[#075E54] text-white px-3.5 py-2.5 flex items-center justify-between shrink-0 shadow-sm z-20">
          <div className="flex items-center gap-2.5">
            <button
              onClick={resetJourney}
              title="Reset Chat"
              className="p-1 -ml-1 text-white/80 hover:text-white"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <div className="w-9 h-9 rounded-full bg-white text-[#075E54] font-bold flex items-center justify-center text-xs shadow-inner">
              AS
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-xs leading-none">
                  Accel Sathi Business
                </span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              </div>
              <span className="text-[10px] text-white/80 leading-none">
                online · Airtel SYNC
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded-full bg-[#128C7E] text-[10px] font-medium border border-white/20">
              Simulated WhatsApp
            </span>
          </div>
        </div>

        {/* WhatsApp Chat Messages Stream */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 scrollbar-none">
          {/* Synthetic Demo Notice */}
          <div className="text-center my-1">
            <span className="inline-block px-3 py-1 rounded-lg bg-[#FFEECD] text-[#856404] text-[10px] font-medium shadow-2xs">
              🔒 Simulated WhatsApp · No real data stored · DPDP 2023
            </span>
          </div>

          {messages.map((msg) => {
            const isSathi = msg.sender === "sathi";

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSathi ? "items-start" : "items-end"} animate-in fade-in`}
              >
                {/* Standard Message Bubble */}
                {msg.text && (
                  <div
                    className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed shadow-2xs relative ${
                      isSathi
                        ? "bg-white text-[#0F1A2E] rounded-tl-sm border border-[#E3E6EC]"
                        : "bg-[#DCF8C6] text-[#0F1A2E] rounded-tr-sm"
                    }`}
                  >
                    <p className="whitespace-pre-line">{msg.text}</p>
                    <div className="flex items-center justify-end gap-1 mt-1 text-[9px] text-[#5B6475]">
                      <span>{msg.timestamp}</span>
                      {!isSathi && <CheckCheck className="w-3 h-3 text-[#34B7F1]" />}
                    </div>
                  </div>
                )}

                {/* Quick Reply Action Buttons */}
                {msg.type === "quick_replies" && msg.options && (
                  <div className="flex flex-wrap gap-1.5 mt-2 max-w-[90%]">
                    {msg.options.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => handleOptionSelect(opt)}
                        className="px-3 py-2 rounded-full bg-white border border-[#128C7E] text-[#075E54] text-xs font-semibold hover:bg-[#E8F5E9] active:scale-95 transition-all shadow-2xs flex items-center gap-1.5 min-h-[44px]"
                      >
                        <span>{opt.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Transparent Quote Bubble */}
                {msg.type === "quote" && msg.payload && (
                  <div className="w-[90%] bg-white rounded-2xl rounded-tl-sm p-4 border border-[#E3E6EC] shadow-sm space-y-3 mt-1 text-xs">
                    <div className="flex items-center justify-between border-b pb-2">
                      <span className="font-bold text-[#0F1A2E] flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-[#E4002B]" />
                        One Transparent Quote
                      </span>
                      <Pill variant="simulated" label="Simulated" />
                    </div>

                    <div className="p-3 rounded-xl bg-[#F4F5F8] flex items-center justify-between">
                      <div>
                        <span className="text-[10px] text-[#5B6475] uppercase block font-semibold">
                          Monthly Price
                        </span>
                        <strong className="text-base text-[#0F1A2E]">
                          ₹{(msg.payload as QuotePayload).monthlyTotal.toLocaleString("en-IN")}/mo
                        </strong>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] text-[#5B6475] uppercase block font-semibold">
                          Setup & Hardware
                        </span>
                        <span className="text-xs font-bold text-[#12805C]">
                          ₹{(msg.payload as QuotePayload).setupFee === 0 ? "0 (Waived)" : (msg.payload as QuotePayload).setupFee}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-1">
                      <span className="text-[10px] font-semibold text-[#5B6475] uppercase tracking-wider block">
                        Included Products
                      </span>
                      {(msg.payload as QuotePayload).bundle.items.map((item: BundleItem) => (
                        <div key={item.productId} className="flex items-start justify-between text-[11px] gap-2">
                          <span className="text-[#0F1A2E] font-medium">
                            {item.quantity}x {item.productName}
                          </span>
                          <span className="text-[#5B6475] shrink-0 italic">
                            {item.reason}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t flex items-center justify-between text-[10px] text-[#5B6475]">
                      <span>{(msg.payload as QuotePayload).contractMonths} Months Contract</span>
                      <span className="text-[#12805C] font-semibold">Taxes & Hardware Included</span>
                    </div>
                  </div>
                )}

                {/* Specimen Applicant Options */}
                {msg.type === "kyc_specimens" && msg.options && (
                  <div className="w-[92%] grid grid-cols-2 gap-2 mt-2">
                    {msg.options.map((opt) => (
                      <button
                        key={opt.value}
                        onClick={() => handleOptionSelect(opt)}
                        className="p-2.5 rounded-xl bg-white border border-[#E3E6EC] hover:border-[#128C7E] text-left text-xs transition-all shadow-2xs hover:bg-[#F9FAFB] min-h-[44px] flex flex-col justify-center"
                      >
                        <span className="font-bold text-[#0F1A2E] block">{opt.label.split("·")[0]}</span>
                        <span className="text-[10px] text-[#5B6475] truncate block">{opt.label.split("·")[1]}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* KYC Specimen Attachments (Simulated User Sending Documents) */}
                {msg.type === "kyc_attachments" && msg.payload && (
                  <div className="w-[85%] bg-[#DCF8C6] rounded-2xl rounded-tr-sm p-3 shadow-2xs space-y-2 mt-1">
                    <div className="flex items-center justify-between text-[10px] text-[#075E54] font-semibold">
                      <span>4 Document Images Attached</span>
                      <span>{(msg.payload as AttachmentPayload).applicantId}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      {["gst_certificate", "udyam_certificate", "address_proof", "signatory_id"].map((doc) => (
                        <div key={doc} className="relative aspect-4/3 rounded-lg overflow-hidden border border-black/10 bg-white">
                          <Image
                            src={`/api/specimen/${(msg.payload as AttachmentPayload).applicantId}/${doc}`}
                            alt={doc}
                            fill
                            sizes="(max-width: 420px) 150px, 180px"
                            className="object-cover"
                            unoptimized
                          />
                          <span className="absolute bottom-1 left-1 right-1 px-1 py-0.5 rounded bg-black/60 text-white text-[8px] truncate text-center">
                            {doc.replace("_", " ")}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="flex items-center justify-end gap-1 text-[9px] text-[#5B6475]">
                      <span>{msg.timestamp}</span>
                      <CheckCheck className="w-3 h-3 text-[#34B7F1]" />
                    </div>
                  </div>
                )}

                {/* KYC Verification Outcome Bubble */}
                {msg.type === "kyc_result" && msg.payload && (
                  <div className="w-[90%] bg-white rounded-2xl rounded-tl-sm p-3.5 border border-[#E3E6EC] shadow-sm space-y-2.5 mt-1 text-xs">
                    <div className="flex items-center justify-between border-b pb-2">
                      <span className="font-bold text-[#0F1A2E] flex items-center gap-1.5">
                        <FileCheck className="w-4 h-4 text-[#12805C]" />
                        KYC Outcome: {(msg.payload as KycResultPayload).overallStatus}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold">
                        {(msg.payload as KycResultPayload).statusPill}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {(msg.payload as KycResultPayload).documentChecks?.map((check) => (
                        <div key={check.docType} className="flex items-start justify-between text-[11px]">
                          <span className="font-medium text-[#0F1A2E] capitalize">
                            {(check.label?.[locale] || check.label?.en || check.docType || "Document").replace("_", " ")}
                          </span>
                          <span className="text-[10px] text-[#5B6475] italic max-w-[60%] text-right truncate">
                            {check.reason?.[locale] || check.reason?.en || "Verified"}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* UPI Mandate Bubble */}
                {msg.type === "upi_mandate" && msg.payload && (
                  <div className="w-[90%] bg-white rounded-2xl rounded-tl-sm p-4 border border-[#E3E6EC] shadow-sm space-y-3 mt-1 text-xs">
                    <div className="flex items-center justify-between border-b pb-2">
                      <span className="font-bold text-[#0F1A2E] flex items-center gap-1.5">
                        <CreditCard className="w-4 h-4 text-[#E4002B]" />
                        UPI AutoPay Mandate
                      </span>
                      <Pill variant="simulated" label="Simulated" />
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#F0FDF4] border border-[#12805C]/20 text-[11px] text-[#0F1A2E] space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>Recurring Mandate:</span>
                        <span>₹{(msg.payload as UpiPayload).monthlyAmount.toLocaleString("en-IN")}/mo</span>
                      </div>
                      <p className="text-[10px] text-[#5B6475] leading-relaxed">
                        Zero debit today. First deduction starts on Day 5–8 only after live activation.
                      </p>
                    </div>

                    <button
                      id="btn-whatsapp-auth-order"
                      onClick={() => handleOptionSelect({ label: "Authorize Mandate & Confirm Order", value: "auth_order" })}
                      className="w-full py-2.5 rounded-xl bg-[#128C7E] hover:bg-[#075E54] text-white text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2"
                    >
                      <CheckCheck className="w-4 h-4" />
                      Authorize Mandate & Place Order
                    </button>
                  </div>
                )}

                {/* Interactive Order Tracker Inside WhatsApp */}
                {msg.type === "tracker" && msg.payload && (
                  <div className="w-[92%] bg-white rounded-2xl rounded-tl-sm p-4 border border-[#E3E6EC] shadow-sm space-y-3 mt-1 text-xs">
                    <div className="flex items-center justify-between border-b pb-2">
                      <span className="font-bold text-[#0F1A2E] flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-[#E4002B]" />
                        Live Installation Tracker
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold font-mono">
                        {(msg.payload as OrderPayload).orderId}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-[#F4F5F8] text-[11px] flex justify-between items-center">
                      <span className="text-[#5B6475]">Target Activation:</span>
                      <strong className="text-[#12805C]">5 to 8 Days</strong>
                    </div>

                    {/* Timeline Stages */}
                    <div className="space-y-3 pl-3 border-l-2 border-[#E3E6EC] relative">
                      {[
                        { title: "Day 0: Order Placed", desc: "Token registered under DPDP Act 2023", done: true },
                        { title: "Day 0–1: Docs Verified", desc: "Premises optical line reserved", done: activeTrackerMilestone >= 1 },
                        { title: "Day 2: Engineer Scheduled", desc: "Hardware dispatched", done: activeTrackerMilestone >= 2 },
                        { title: "Day 5–8: Line Live", desc: "Fibre verified and certified", done: activeTrackerMilestone >= 3 },
                      ].map((st, i) => (
                        <div key={st.title} className="relative pl-3">
                          <span
                            className={`absolute -left-[19px] top-0.5 w-3.5 h-3.5 rounded-full text-[9px] flex items-center justify-center ${
                              st.done ? "bg-[#12805C] text-white" : "bg-[#E3E6EC] text-[#5B6475]"
                            }`}
                          >
                            {st.done ? "✓" : i + 1}
                          </span>
                          <p className={`font-bold text-[11px] ${st.done ? "text-[#0F1A2E]" : "text-[#5B6475]"}`}>
                            {st.title}
                          </p>
                          <p className="text-[10px] text-[#5B6475]">{st.desc}</p>
                        </div>
                      ))}
                    </div>

                    {/* Demo Speed Simulation Toggle */}
                    <div className="pt-2 border-t flex items-center justify-between gap-2">
                      <button
                        id="btn-whatsapp-demo-speed"
                        onClick={() => {
                          setActiveTrackerMilestone(0);
                          setDemoSpeedActive(true);
                        }}
                        disabled={demoSpeedActive}
                        className="flex-1 py-1.5 px-2 rounded-lg bg-[#FDECEF] border border-[#E4002B]/20 text-[#E4002B] text-[10px] font-semibold flex items-center justify-center gap-1 hover:bg-[#FCD9E0]"
                      >
                        <Zap className="w-3 h-3" />
                        {demoSpeedActive ? "Simulating..." : "Demo Speed (Days → Secs)"}
                      </button>

                      {callbackRequested ? (
                        <span className="text-[10px] text-[#12805C] font-semibold">
                          Callback Confirmed ✓
                        </span>
                      ) : (
                        <button
                          id="btn-whatsapp-callback"
                          onClick={handleWhatsAppCallback}
                          className="py-1.5 px-2 rounded-lg bg-gray-100 text-[#0F1A2E] text-[10px] font-semibold flex items-center gap-1 hover:bg-gray-200"
                        >
                          <PhoneCall className="w-3 h-3 text-[#E4002B]" />
                          2-Hr Callback
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>

        {/* WhatsApp Bottom Input Bar */}
        <form
          onSubmit={handleSendMessage}
          className="bg-[#F0F2F5] px-3 py-2 flex items-center gap-2 border-t border-[#E3E6EC] shrink-0"
        >
          <button
            type="button"
            title="Simulated Attachment"
            className="text-[#5B6475] hover:text-[#0F1A2E] p-1"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type a message or tap options above..."
            className="flex-1 bg-white rounded-full px-4 py-2 text-xs border border-[#E3E6EC] focus:outline-none focus:ring-1 focus:ring-[#128C7E]"
          />

          <button
            type="submit"
            disabled={!inputText.trim()}
            className="w-8 h-8 rounded-full bg-[#128C7E] text-white flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
}
/** The scripted guided demo, or (V10b) the Ask Sathi agent in a chat skin that ends in a paid test order. */
export default function WhatsAppPage() {
  const { t } = useLocale();
  const [mode, setMode] = useState<"guided" | "shop">("guided");
  return (
    <>
      <div className="mx-auto flex max-w-md gap-2 px-3 pt-3" role="group">
        {(["guided", "shop"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            data-testid={`wa-mode-${m}`}
            className={`min-h-[44px] flex-1 rounded-full border px-3 text-sm font-semibold ${
              mode === m ? "border-[#075E54] bg-[#075E54] text-white" : "border-[var(--color-border)] bg-white"
            }`}
          >
            {t(`waShop.${m}`)}
          </button>
        ))}
      </div>
      {mode === "guided" ? (
        <GuidedChat />
      ) : (
        <div className="px-3 py-3">
          <AgentShopChat />
        </div>
      )}
    </>
  );
}
