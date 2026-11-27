import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import catalogue from "@/server/data/catalogue.json";
import { LocaleProvider } from "@/context/LocaleContext";
import { HeroVisual } from "@/components/landing/HeroVisual";
import { ModelViewer } from "@/components/products/ModelViewer";
import { fallbackReason } from "./capability";
import { MODELS, PRODUCT_MODEL_KIND, isModelKind } from "./models";

const ok = { reducedMotion: false, saveData: false, deviceMemory: 4, webgl: true };

describe("3D capability", () => {
  it("falls back for reduced motion, Save-Data, little memory and no WebGL", () => {
    expect(fallbackReason(ok)).toBeNull();
    expect(fallbackReason({ ...ok, deviceMemory: undefined })).toBeNull();
    expect(fallbackReason({ ...ok, reducedMotion: true })).toBe("reduced_motion");
    expect(fallbackReason({ ...ok, saveData: true })).toBe("save_data");
    expect(fallbackReason({ ...ok, deviceMemory: 2 })).toBe("low_memory");
    expect(fallbackReason({ ...ok, webgl: false })).toBe("no_webgl");
  });
});

describe("3D models", () => {
  it("gives every catalogue product the model kind its content file names", () => {
    expect(catalogue).toHaveLength(25);
    for (const { productId } of catalogue) {
      const content = JSON.parse(fs.readFileSync(`scripts/content/products/${productId}.json`, "utf8")) as { model3d: { kind: string } };
      expect(isModelKind(content.model3d.kind), productId).toBe(true);
      expect(PRODUCT_MODEL_KIND[productId], productId).toBe(content.model3d.kind);
    }
  });

  it("builds each model from solids with finite sizes inside the frame", () => {
    for (const [kind, parts] of Object.entries(MODELS)) {
      expect(parts.length, kind).toBeGreaterThan(3);
      for (const part of parts) {
        expect([...part.d, ...part.p].every(Number.isFinite), kind).toBe(true);
        expect(Math.max(...part.p.map(Math.abs)), kind).toBeLessThanOrEqual(2);
      }
    }
  });

  it("has a studio picture for all 25 products and the home poster", () => {
    for (const { productId } of catalogue) {
      expect(fs.statSync(`public/products/${productId}/studio.webp`).size, productId).toBeGreaterThan(2000);
    }
    expect(fs.statSync("public/hero-poster.webp").size).toBeGreaterThan(2000);
  });
});

describe("3D fallbacks", () => {
  afterEach(() => vi.restoreAllMocks());
  // jsdom has no WebGL, which is exactly the case under test.
  const noWebGl = () => vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);

  it("the viewer shows the studio picture when WebGL is unavailable", async () => {
    noWebGl();
    render(
      <LocaleProvider>
        <ModelViewer productId="P23" productName="Cloud CCTV" kind="cctv" />
      </LocaleProvider>
    );
    await waitFor(() => expect(screen.getByTestId("model-viewer").dataset.state).toBe("no_webgl"));
    expect(screen.getByTestId("model-fallback").getAttribute("src")).toContain("studio.webp");
    expect(screen.queryByRole("button", { name: "Reset view" })).toBeNull();
  });

  it("the home page keeps the poster when WebGL is unavailable", async () => {
    noWebGl();
    render(<HeroVisual />);
    // The scene waits for the visitor, so give it a sign.
    window.dispatchEvent(new Event("pointerdown"));
    await waitFor(() => expect(screen.getByTestId("hero-visual").dataset.state).toBe("no_webgl"), { timeout: 4000 });
    expect(screen.getByTestId("hero-poster").className).not.toContain("invisible");
  });
});
