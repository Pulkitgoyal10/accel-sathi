"use client";

/**
 * V10b: the chat skin over the same agent and APIs as the web. It only forwards: /api/agent explains,
 * the cart, review and order routes decide every price, and the mock bank reports the payment.
 * Labelled Simulated: this is not the Meta WhatsApp API.
 */
import React, { useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Pill } from "@/components/ui/Pill";
import { RouteTracker } from "@/components/orders/RouteTracker";
import { useLocale } from "@/context/LocaleContext";
import { agentResponseSchema, AGENT_MAX_CHARS, AGENT_MAX_TURNS, type AgentRequest } from "@/lib/agentContract";
import { announceAccountChange, fetchMe, requestCode, saveQuoteToAccount, submitCode } from "@/lib/accountClient";
import { postCart } from "@/lib/cartClient";
import { checkoutReviewResponseSchema, type CheckoutReview } from "@/lib/checkoutContract";
import { postOrder } from "@/lib/orderKey";
import { routeStage } from "@/domain/progress";

const PURPOSES = ["advisor", "kyc", "order_tracking"] as const;
const inr = new Intl.NumberFormat("en-IN");
const money = (n: number) => `₹${inr.format(n)}`;
const post = (url: string, body: unknown) =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });

type Message = { role: "user" | "assistant"; text: string };
type Step =
  | { at: "chat" }
  | { at: "save"; productIds: string[] }
  | { at: "quote"; review: CheckoutReview }
  | { at: "pay"; intentId: string; totalInr: number }
  | { at: "paid"; orderId: string; status: string };

export function AgentShopChat() {
  const { t, locale } = useLocale();
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [offer, setOffer] = useState<string[] | null>(null);
  const [step, setStep] = useState<Step>({ at: "chat" });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  // The order consents are asked for separately from the sign-in one.
  const [consented, setConsented] = useState(false);
  const [email] = useState(() => `wa-demo-${Math.random().toString(36).slice(2, 10)}@example.test`);
  const end = useRef<HTMLDivElement>(null);

  const say = (role: Message["role"], line: string) => {
    setMessages((m) => [...m, { role, text: line }]);
    setTimeout(() => end.current?.scrollIntoView?.({ block: "nearest" }), 0);
  };

  /** Runs one step; any failure leaves the chat where it was, with a plain message. */
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem(null);
    try {
      await work();
    } catch (error) {
      setProblem(error instanceof Error && error.message.startsWith("waShop.") ? error.message : "waShop.failed");
    } finally {
      setBusy(false);
    }
  }

  const ask = (question: string) =>
    run(async () => {
      const history = [...messages, { role: "user" as const, text: question }];
      say("user", question);
      setText("");
      const body: AgentRequest = {
        messages: history.slice(-AGENT_MAX_TURNS).map((m) => ({ role: m.role, content: m.text.slice(0, AGENT_MAX_CHARS) })),
        lang: locale,
        context: { page: "other" },
      };
      const answer = agentResponseSchema.parse(await (await post("/api/agent", body)).json());
      say("assistant", answer.reply);
      const quote = answer.actions.find((a) => a.type === "open_quote");
      const ids = quote?.type === "open_quote" ? quote.productIds : answer.cards.map((c) => c.productId);
      if (ids.length > 0) {
        setOffer(ids);
        setStep({ at: "chat" });
      }
    });

  /** Puts the offered products in the account cart and asks the server to price them. */
  async function price(productIds: string[]) {
    for (const productId of productIds) await postCart({ op: "add", productId });
    const review = checkoutReviewResponseSchema.parse(await (await post("/api/checkout/review", {})).json());
    if (!review.quoteToken || !review.cart.priced) throw new Error("waShop.nothing");
    await saveQuoteToAccount(review.quoteToken);
    setStep({ at: "quote", review });
    say("assistant", t("waShop.saved"));
  }

  const startSave = (productIds: string[]) =>
    run(async () => {
      const me = await fetchMe();
      if (me?.user) await price(productIds);
      else setStep({ at: "save", productIds });
    });

  const signIn = (productIds: string[]) =>
    run(async () => {
      const sent = await requestCode("email", email);
      if (!sent.ok) throw new Error("waShop.failed");
      if (!sent.demoCode) throw new Error("waShop.noDemoCode");
      const signedIn = await submitCode("email", email, sent.demoCode, locale);
      if (!signedIn.ok) throw new Error("waShop.failed");
      announceAccountChange();
      say("user", t("waShop.code", { code: sent.demoCode }));
      await price(productIds);
    });

  const order = (review: CheckoutReview) =>
    run(async () => {
      const checkboxes = Object.fromEntries(PURPOSES.map((p) => [p, true]));
      const consent = (await (await post("/api/consent", { purposes: [...PURPOSES], checkboxes, language: locale })).json()) as { consentToken?: string };
      if (!consent.consentToken) throw new Error("waShop.failed");
      const { res, json } = await postOrder<{ payUrl?: string }>({
        consentToken: consent.consentToken,
        quoteToken: review.quoteToken,
        paymentMethod: "upi_id",
        install: { city: "Ludhiana", area: "Main Market" },
      });
      const intentId = json.payUrl?.split("/").pop();
      if (!res.ok || !intentId) throw new Error("waShop.failed");
      setStep({ at: "pay", intentId, totalInr: review.cart.priced!.monthlyTotalInr + review.cart.priced!.oneTimeSetupInr });
      say("assistant", t("waShop.ordered"));
    });

  const pay = (intentId: string) =>
    run(async () => {
      const res = await post(`/api/payments/intent/${intentId}`, { outcome: "success", method: "upi_id", billing: "monthly" });
      const paid = (await res.json()) as { orderId?: string };
      if (!res.ok || !paid.orderId) throw new Error("waShop.failed");
      const detail = (await (await fetch(`/api/account/orders/${paid.orderId}`, { cache: "no-store" })).json()) as { order?: { status: string } };
      const status = detail.order?.status ?? "";
      if (routeStage(status) === null) throw new Error("waShop.failed");
      setStep({ at: "paid", orderId: paid.orderId, status });
    });

  const bubble = "max-w-[85%] whitespace-pre-line break-words rounded-2xl p-3 text-sm leading-relaxed shadow-xs";
  const card = "space-y-2 rounded-2xl border border-[var(--color-border)] bg-white p-3 text-sm";

  return (
    <div className="mx-auto w-full max-w-md space-y-3 rounded-2xl bg-[#EFEAE2] p-3" data-testid="wa-shop">
      <p className="rounded-lg bg-[#FFEECD] p-2 text-center text-xs font-semibold text-[#6B5204]">{t("waShop.tag")}</p>
      <div className="space-y-2" aria-live="polite">
        <p className={`${bubble} bg-white`}>{t("waShop.hello")}</p>
        {messages.map((m, i) => (
          <p key={i} className={`${bubble} ${m.role === "user" ? "ml-auto bg-[#DCF8C6]" : "bg-white"}`} data-testid={`wa-${m.role}`}>
            {m.text}
          </p>
        ))}

        {step.at === "chat" && offer && (
          <Button type="button" className="min-h-[44px] w-full text-sm" disabled={busy} onClick={() => void startSave(offer)} data-testid="wa-save-offer">
            {t("waShop.save")}
          </Button>
        )}

        {step.at === "save" && (
          <div className={card}>
            <p>{t("waShop.saveIntro")}</p>
            <p className="text-xs text-[var(--color-muted)]">
              {t("waShop.email")}: <span className="break-all font-mono">{email}</span>
            </p>
            <label className="flex min-h-[44px] items-center gap-2">
              <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} data-testid="wa-agree" />
              {t("waShop.agree")}
            </label>
            <Button type="button" className="min-h-[44px] w-full text-sm" disabled={busy || !agreed} onClick={() => void signIn(step.productIds)} data-testid="wa-sign-in">
              {t("waShop.save")}
            </Button>
          </div>
        )}

        {step.at === "quote" && step.review.cart.priced && (
          <div className={card} data-testid="wa-quote">
            <h2 className="font-bold">{t("waShop.quoteTitle")}</h2>
            <ul>
              {step.review.cart.priced.lines.map((l) => (
                <li key={l.productId} className="flex justify-between gap-2">
                  <span>{l.productName}</span>
                  <span className="shrink-0">{money(l.totalMonthlyInr)}</span>
                </li>
              ))}
            </ul>
            <p className="font-bold">
              {t("waShop.monthly", { amount: money(step.review.cart.priced.monthlyTotalInr), setup: money(step.review.cart.priced.oneTimeSetupInr) })}
            </p>
            <p className="text-xs text-[var(--color-muted)]">{t("waShop.install")}</p>
            <ul className="text-xs text-[var(--color-muted)]">
              {PURPOSES.map((p) => (
                <li key={p}>• {t(`checkout.consent_${p}`)}</li>
              ))}
            </ul>
            <label className="flex min-h-[44px] items-center gap-2 text-xs">
              <input type="checkbox" className="h-5 w-5 accent-[var(--color-brand)]" checked={consented} onChange={(e) => setConsented(e.target.checked)} data-testid="wa-consent" />
              {t("checkout.consent")}
            </label>
            <Button type="button" className="min-h-[44px] w-full text-sm" disabled={busy || !consented} onClick={() => void order(step.review)} data-testid="wa-order">
              {t("waShop.checkout")}
            </Button>
          </div>
        )}

        {step.at === "pay" && (
          <div className={card}>
            <p className="font-bold">{money(step.totalInr)}</p>
            <Button type="button" className="min-h-[44px] w-full text-sm" disabled={busy} onClick={() => void pay(step.intentId)} data-testid="wa-pay">
              {t("waShop.pay")}
            </Button>
          </div>
        )}

        {step.at === "paid" && (
          <div className={card} data-testid="wa-paid">
            <h2 className="font-bold">{t("waShop.paid")}</h2>
            <p className="break-all font-mono text-xs">{step.orderId}</p>
            <Pill variant="simulated">{t("checkout.simulated")}</Pill>
            <RouteTracker stage={routeStage(step.status) ?? 0} />
            <Link href={`/order/${step.orderId}`} className="inline-flex min-h-[44px] items-center font-bold text-[#B30022] underline">
              {t("waShop.openOrder")}
            </Link>
          </div>
        )}
        {busy && (
          <p role="status" className="text-xs text-[var(--color-muted)]">
            {t("general.loading")}
          </p>
        )}
        {problem && (
          <p role="alert" className={`${bubble} bg-[#FDECEA] text-[var(--color-danger)]`}>
            {t(problem)}
          </p>
        )}
        <div ref={end} />
      </div>

      {messages.length === 0 && (
        <Button type="button" variant="outline" className="min-h-[44px] w-full bg-white text-sm" disabled={busy} onClick={() => void ask(t("waShop.example"))} data-testid="wa-example">
          {t("waShop.example")}
        </Button>
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !busy) void ask(text.trim());
        }}
      >
        <input
          className="min-h-[44px] min-w-0 flex-1 rounded-full border border-[var(--color-border)] bg-white px-4 text-base"
          value={text}
          maxLength={AGENT_MAX_CHARS}
          onChange={(e) => setText(e.target.value)}
          aria-label={t("waShop.input")}
          placeholder={t("waShop.input")}
          autoComplete="off"
        />
        <Button type="submit" className="min-h-[44px] text-sm" disabled={busy || !text.trim()}>
          {t("waShop.send")}
        </Button>
      </form>
    </div>
  );
}
