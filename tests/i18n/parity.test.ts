import { describe, expect, it } from "vitest";
import en from "@/i18n/en.json";
import hi from "@/i18n/hi.json";
import pa from "@/i18n/pa.json";

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      Object.assign(out, flatten(v as Record<string, unknown>, full));
    } else {
      out[full] = v;
    }
  }
  return out;
}

const flatEn = flatten(en as Record<string, unknown>);
const others = {
  hi: flatten(hi as Record<string, unknown>),
  pa: flatten(pa as Record<string, unknown>),
};

/** "{amount}" style placeholders must survive translation unchanged. */
function placeholders(s: string): string[] {
  return [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

describe("i18n key parity (en → hi, pa)", () => {
  it("en has keys", () => {
    expect(Object.keys(flatEn).length).toBeGreaterThan(50);
  });

  for (const [loc, flat] of Object.entries(others)) {
    it(`every en key exists in ${loc} with a non-empty string`, () => {
      const missing = Object.keys(flatEn).filter(
        (k) => typeof flat[k] !== "string" || (flat[k] as string).trim() === "",
      );
      expect(missing).toEqual([]);
    });

    it(`${loc} has no keys that en lacks`, () => {
      const extra = Object.keys(flat).filter((k) => !(k in flatEn));
      expect(extra).toEqual([]);
    });

    it(`${loc} keeps every {placeholder} of en`, () => {
      const bad = Object.keys(flatEn).filter(
        (k) =>
          typeof flat[k] === "string" &&
          placeholders(flatEn[k] as string).join(",") !== placeholders(flat[k] as string).join(","),
      );
      expect(bad).toEqual([]);
    });
  }
});
