// @vitest-environment node
import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import catalogueJson from "../../src/server/data/catalogue.json";

const ROOT = process.cwd();
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts", "content", "images.json"), "utf8")) as Record<
  string,
  { src: string; alt: string; w: number; h: number; blur: string; credit: { source: string; author: string; license: string; pageUrl: string } }[]
>;
const ids = (catalogueJson as { productId: string }[]).map((p) => p.productId);

function dirSize(dir: string): number {
  return fs.readdirSync(dir, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? dirSize(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
}

describe("product images (V2a pipeline output)", () => {
  it("has 3 images per product in the manifest", () => {
    expect(Object.keys(manifest).sort()).toEqual([...ids].sort());
    for (const id of ids) {
      expect(manifest[id]).toHaveLength(3);
      manifest[id].forEach((im, i) => {
        expect(im.src).toBe(`/products/${id}/${i + 1}.webp`);
        expect(im.blur).toMatch(/^data:image\/webp;base64,/);
        expect(im.alt.length).toBeGreaterThan(2);
      });
    }
  });

  it("wrote WebP and AVIF at 400, 800 and 1200 px wide for every image", async () => {
    for (const id of ids) {
      for (let n = 1; n <= 3; n++) {
        for (const [suffix, w] of [["-400", 400], ["", 800], ["-1200", 1200]] as const) {
          for (const ext of ["webp", "avif"]) {
            const file = path.join(ROOT, "public", "products", id, `${n}${suffix}.${ext}`);
            expect(fs.existsSync(file), file).toBe(true);
          }
          const meta = await sharp(path.join(ROOT, "public", "products", id, `${n}${suffix}.webp`)).metadata();
          expect(meta.width).toBe(w);
          expect(meta.height).toBe(Math.round((w * 2) / 3));
        }
      }
    }
  }, 60_000);

  it("uses 75 different photos (no image repeated across slots or products)", () => {
    const files = ids.flatMap((id) => [1, 2, 3].map((n) => path.join(ROOT, "public", "products", id, `${n}-400.webp`)));
    const hashes = new Set(files.map((f) => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex")));
    expect(hashes.size).toBe(75);
    const pages = ids.flatMap((id) => manifest[id].map((i) => i.credit.pageUrl).filter(Boolean));
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("keeps the committed images under 15 MB", () => {
    expect(dirSize(path.join(ROOT, "public", "products"))).toBeLessThan(15 * 1024 * 1024);
  });

  it("keeps source, author, licence and page URL for every photo, and lists each in ASSET_CREDITS.md", () => {
    const credits = fs.readFileSync(path.join(ROOT, "docs", "ASSET_CREDITS.md"), "utf8");
    for (const id of ids) {
      for (const im of manifest[id]) {
        expect(credits).toContain(im.src);
        expect(im.credit.source.length).toBeGreaterThan(0);
        expect(im.credit.author.length).toBeGreaterThan(0);
        if (im.credit.source === "Pixabay") {
          expect(im.credit.license).toBe("Pixabay Content License");
          expect(im.credit.pageUrl).toMatch(/^https:\/\/pixabay\.com\//);
        }
      }
    }
  });

  it("never stores an API key in the manifest, credits or query docs", () => {
    for (const f of [["scripts", "content", "images.json"], ["scripts", "content", "image-choices.json"], ["docs", "ASSET_CREDITS.md"], ["docs", "IMAGE_QUERIES.md"]]) {
      const text = fs.readFileSync(path.join(ROOT, ...f), "utf8");
      expect(text, f.join("/")).not.toMatch(/[?&]key=/i);
    }
  });

  it("wrote the contact sheet for human approval", () => {
    expect(fs.statSync(path.join(ROOT, "docs", "v2", "screens", "V2a", "images.png")).size).toBeGreaterThan(10_000);
  });
});
