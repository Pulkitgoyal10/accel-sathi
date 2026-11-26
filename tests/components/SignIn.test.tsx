import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SignInSheet } from "@/components/account/SignInSheet";
import { LocaleProvider } from "@/context/LocaleContext";
import { _resetGuestSession, ensureGuestSession } from "@/lib/accountClient";

const calls: { url: string; body?: unknown }[] = [];
function stubFetch(routes: Record<string, { status?: number; body: unknown }>) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { body?: string }) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body) : undefined });
      const r = routes[url];
      return new Response(JSON.stringify(r?.body ?? {}), { status: r?.status ?? 200 });
    })
  );
}

beforeEach(() => {
  calls.length = 0;
  _resetGuestSession();
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} })) as never;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const guestButton = () => screen.getByRole("button", { name: "Continue as guest" });

describe("anonymous session", () => {
  const me = (guest: boolean) => ({ body: { ok: true, otpMode: "demo", signedIn: false, guest } });

  it("is created once, however many interactions there are", async () => {
    stubFetch({ "/api/account/me": me(false), "/api/auth/sign-in/anonymous": { body: {} } });
    await Promise.all([ensureGuestSession(), ensureGuestSession(), ensureGuestSession()]);
    expect(calls.map((c) => c.url)).toEqual(["/api/account/me", "/api/auth/sign-in/anonymous"]);
  });

  it("is not created again for a visitor who already has one", async () => {
    stubFetch({ "/api/account/me": me(true) });
    await ensureGuestSession();
    expect(calls.map((c) => c.url)).toEqual(["/api/account/me"]);
  });
});

describe("sign-in sheet", () => {
  const open = (over: Partial<React.ComponentProps<typeof SignInSheet>> = {}) => {
    const props = { open: true, onOpenChange: vi.fn(), otpMode: "demo" as const, onSignedIn: vi.fn(async () => true), ...over };
    render(<SignInSheet {...props} />, { wrapper: LocaleProvider });
    return props;
  };

  it("needs consent before it will send a code, and always offers to stay a guest", () => {
    const props = open();
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ramesh@demo.test" } });
    const send = screen.getByRole("button", { name: "Send code" });
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(send).toBeEnabled();
    fireEvent.click(guestButton());
    expect(props.onOpenChange).toHaveBeenCalledWith(false);
  });

  it("goes email → code (labelled Simulated) → done", async () => {
    stubFetch({
      "/api/account/otp/send": { body: { ok: true, expiresInSeconds: 600, demoCode: "246810" } },
      "/api/account/otp/verify": { body: { ok: true, user: { name: "Ramesh Kumar", contact: "r••••@demo.test" } } },
    });
    const props = open();
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "ramesh@demo.test" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    await screen.findByLabelText("6-digit code");
    expect(screen.getByTestId("demo-code").textContent).toContain("Simulated — demo code");
    expect(screen.getByTestId("demo-code").textContent).toContain("246810");
    expect(guestButton()).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("6-digit code"), { target: { value: "246810" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify and sign in" }));
    await screen.findByText("Signed in as Ramesh Kumar");
    expect(props.onSignedIn).toHaveBeenCalledWith({ name: "Ramesh Kumar", contact: "r••••@demo.test" });
    // Contacts travel only in POST bodies.
    expect(calls.every((c) => !c.url.includes("ramesh"))).toBe(true);
  });

  it("shows a loading state, then a readable error", async () => {
    stubFetch({ "/api/account/otp/send": { status: 429, body: { ok: false, code: "RATE_LIMITED" } } });
    open();
    fireEvent.change(screen.getByLabelText("Email address"), { target: { value: "a@demo.test" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Send code" }));
    expect(screen.getByRole("button", { name: /Sending/ })).toHaveAttribute("aria-busy", "true");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Too many requests"));
    expect(guestButton()).toBeInTheDocument();
  });

  it("offers mobile sign-in only in demo mode", () => {
    open({ otpMode: "live" });
    expect(screen.queryByRole("button", { name: "Mobile" })).toBeNull();
    cleanup();
    open({ otpMode: "demo" });
    fireEvent.click(screen.getByRole("button", { name: "Mobile" }));
    expect(screen.getByLabelText("10-digit mobile number")).toHaveAttribute("inputmode", "tel");
  });
});
