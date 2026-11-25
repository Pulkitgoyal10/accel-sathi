/**
 * Product content for MongoDB (V2a). Source of truth: scripts/content/products/*.json (25 files) and
 * scripts/content/images.json (made by scripts/build-images.ts). No prices live in content: prices are
 * rendered from the catalogue at runtime. The "no_gstin_needed" badge is computed from rule R_GSTIN,
 * never hand-typed.
 */
import fs from "node:fs";
import path from "node:path";
import { evaluate } from "../../src/domain/eligibility";
import type { SeedConfig } from "./config";
import { catalogue } from "./pricing";

const DIR = path.join(process.cwd(), "scripts", "content");
const noGstinProfile = { cityTier: 1, employeeCount: 10, numSites: 3, hasGstin: false, gstinStatus: null } as const;

interface ImageEntry { src: string; alt: string; w: number; h: number; blur: string }

export function loadProductFile(id: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(DIR, "products", `${id}.json`), "utf8")) as Record<string, unknown>;
}

export function buildProductContent(cfg: SeedConfig) {
  const manifestFile = path.join(DIR, "images.json");
  const manifest: Record<string, ImageEntry[]> = fs.existsSync(manifestFile) ? JSON.parse(fs.readFileSync(manifestFile, "utf8")) : {};
  return catalogue.map((p) => {
    const file = loadProductFile(p.productId) as {
      locale: unknown;
      specs: unknown[];
      reviews: { author: string; rating: number; text: unknown }[];
      model3d: { kind: string };
    };
    const badges: string[] = [];
    const gst = evaluate(p, noGstinProfile).reasons.find((r) => r.ruleId === "R_GSTIN");
    if (gst?.passed) badges.push("no_gstin_needed");
    return {
      productId: p.productId,
      locale: file.locale,
      specs: { rows: file.specs },
      images: (manifest[p.productId] ?? []).map((i) => ({ src: i.src, alt: i.alt, w: i.w, h: i.h, blur: i.blur })),
      model3d: { kind: file.model3d.kind, params: {} },
      badges,
      reviews: file.reviews.map((r) => ({ author: r.author, rating: r.rating, text: r.text, synthetic: true as const })),
      updatedAt: new Date(cfg.today.getTime()),
      source: "seed" as const,
    };
  });
}
