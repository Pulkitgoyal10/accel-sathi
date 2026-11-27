import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, within, cleanup, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AskSathi } from "@/components/ask/AskSathi";
import { EvidenceChips } from "@/components/ask/EvidenceChips";
import { ASK_CHAT_KEY, openAskSathi, contextForPath } from "@/components/ask/askStore";
import { LocaleProvider } from "@/context/LocaleContext";
import type { AgentResponse } from "@/lib/agentContract";
import { fakeCartApi } from "../helpers/cartFetch";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/" }));

const base: AgentResponse = {
  ok: true,
  traceId: "a1b2c3d4-0000-4000-8000-000000000000",
  reply: "The rules engine suggests Biz 5G AirFiber 100. Monthly total ₹999 before GST.",
  evidence: [{ tool: "build_quote", summary: "Price · rule engine · ₹999/month", traceId: "a1b2c3d4-0000", ruleIds: ["R_TIER"] }],
  suggestions: ["Any offers on my plan?"],
  cards: [{ productId: "P04", name: "Biz 5G AirFiber 100", category: "Connectivity", unit: "per site", monthlyInr: 999 }],
  actions: [{ type: "open_quote", productIds: ["P04"] }],
  intent: "plan",
  source: "ai",
  failed: false,
};
const refusal: AgentResponse = {
  ...base,
  reply: "I can only help with Airtel business connections, your quote, verification (KYC) and orders.",
  evidence: [],
  cards: [],
  actions: [{ type: "handoff" }],
  suggestions: ["Talk to a person", "Cheapest internet plan for my shop?", "Where is my installation?"],
  intent: "other",
  source: "template",
  refusal: "off_topic",
  failed: true,
};

let sent: Array<{ messages: { role: string; content: string }[]; lang: string; context: Record<string, unknown> }>;
let answers: AgentResponse[];

beforeEach(() => {
  sessionStorage.clear();
  sent = [];
  answers = [base];
  fakeCartApi();
  const cart = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url !== "/api/agent") return cart(url, init);
    sent.push(JSON.parse(String(init!.body)));
    return new Response(JSON.stringify(answers[Math.min(sent.length - 1, answers.length - 1)]));
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const wrap = (node: React.ReactNode) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider>{node}</LocaleProvider>
    </QueryClientProvider>
  );

async function send(text: string) {
  const replies = screen.queryAllByTestId("ask-reply").length;
  fireEvent.change(screen.getByTestId("ask-input"), { target: { value: text } });
  await act(async () => {
    fireEvent.submit(screen.getByTestId("ask-input").closest("form")!);
  });
  if (!screen.queryByRole("alert")) {
    await waitFor(() => expect(screen.queryAllByTestId("ask-reply").length).toBeGreaterThan(replies));
  }
}

describe("evidence chips", () => {
  it("say where the answer came from, link a price to /verify and each rule to its /trust row", () => {
    wrap(<EvidenceChips evidence={base.evidence} />);
    const price = screen.getByTestId("ask-chip-build_quote");
    expect(price).toHaveTextContent("Price · rule engine · trace a1b2c3d4");
    expect(price).toHaveAttribute("href", "/verify");
    expect(screen.getByTestId("ask-rule-R_TIER")).toHaveAttribute("href", "/trust#rule-R_TIER");
  });

  it("a rule explanation links to that rule; no evidence renders nothing", () => {
    wrap(<EvidenceChips evidence={[{ tool: "explain_rule", summary: "Rule R_GSTIN", ruleIds: ["R_GSTIN"] }]} />);
    expect(screen.getByTestId("ask-chip-explain_rule")).toHaveAttribute("href", "/trust#rule-R_GSTIN");
    cleanup();
    const { container } = wrap(<EvidenceChips evidence={[]} />);
    expect(container.textContent).toBe("");
  });
});

describe("Ask Sathi sheet", () => {
  it("shows the answer with a product card, evidence and buttons only the user taps", async () => {
    wrap(<AskSathi />);
    act(() => openAskSathi());
    await send("mere kirane ke liye plan?");
    const reply = await screen.findByTestId("ask-reply");
    expect(within(reply).getByTestId("ask-card")).toHaveTextContent("Biz 5G AirFiber 100");
    expect(within(reply).getByTestId("ask-chip-build_quote")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(within(reply).getByTestId("ask-action-open_quote"));
    expect(push).toHaveBeenCalledWith("/journey");
  });

  it("refusal state: marked, no evidence or cards, 3 suggestions and the person button", async () => {
    answers = [refusal, base];
    wrap(<AskSathi />);
    act(() => openAskSathi());
    await send("who will win the cricket match?");
    const reply = await screen.findByTestId("ask-reply");
    expect(reply).toHaveAttribute("data-refusal", "off_topic");
    expect(within(reply).queryByTestId("ask-evidence")).toBeNull();
    expect(within(reply).queryByTestId("ask-card")).toBeNull();
    expect(within(screen.getByTestId("ask-suggestions")).getAllByRole("button")).toHaveLength(3);
    expect(within(reply).getByTestId("ask-action-handoff")).toBeInTheDocument();

    // The next question tells the server one turn failed in a row.
    await send("internet plan?");
    await waitFor(() => expect(sent).toHaveLength(2));
    expect(sent[0].context.failedTurns).toBe(0);
    expect(sent[1].context.failedTurns).toBe(1);
  });

  it("keeps the chat in sessionStorage only, and sends at most 8 turns", async () => {
    wrap(<AskSathi />);
    act(() => openAskSathi());
    for (let i = 0; i < 5; i++) await send(`internet plan ${i}`);
    await waitFor(() => expect(sent).toHaveLength(5));
    expect(sent[4].messages).toHaveLength(8);
    expect(JSON.parse(sessionStorage.getItem(ASK_CHAT_KEY)!)).toHaveLength(10);
    expect(JSON.stringify(window.localStorage ?? {})).not.toContain("internet plan");
  });

  it("opens with a page's context and sends its question at once", async () => {
    wrap(<AskSathi />);
    act(() => openAskSathi({ context: { page: "kyc", ruleIds: ["KYC_ADDRESS_FRESH"] }, send: "Why did my document fail?" }));
    await waitFor(() => expect(sent).toHaveLength(1));
    expect(sent[0].context).toMatchObject({ page: "kyc", ruleIds: ["KYC_ADDRESS_FRESH"] });
  });

  it("a failed request keeps the question to send again", async () => {
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 500 }));
    wrap(<AskSathi />);
    act(() => openAskSathi());
    await send("internet plan?");
    expect(await screen.findByRole("alert")).toHaveTextContent("send it again");
    expect(screen.getByTestId("ask-input")).toHaveValue("internet plan?");
  });

  it("disables voice input with a reason where the browser has no speech recognition", () => {
    wrap(<AskSathi />);
    act(() => openAskSathi());
    expect(screen.getByTestId("ask-mic")).toBeDisabled();
    expect(screen.getByTestId("ask-mic")).toHaveAttribute("title", "Voice is not supported in this browser");
  });

  it("reads the page from the address", () => {
    expect(contextForPath("/products/P04")).toEqual({ page: "product", productId: "P04" });
    expect(contextForPath("/order/abc-123")).toEqual({ page: "order", orderId: "abc-123" });
  });
});
