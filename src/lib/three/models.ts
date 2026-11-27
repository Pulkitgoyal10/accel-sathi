/**
 * Every 3D product model, as plain data: a list of simple solids. No model files are downloaded and
 * nothing here imports three, so tests and pages can read it for free.
 * Units are arbitrary; y is up; each model fits inside about 4 x 4 x 4 around the origin.
 */
export type PartColor = "body" | "dark" | "brand" | "light" | "glass" | "metal";
export type Vec3 = [number, number, number];

export interface Part {
  /** box [w, h, d] · cyl [rTop, rBottom, height] · sphere [radius, thetaLength?] · torus [radius, tube, arc?] */
  s: "box" | "cyl" | "sphere" | "torus";
  d: number[];
  p: Vec3;
  r?: Vec3;
  c: PartColor;
}

export const PALETTE: Record<PartColor, number> = {
  body: 0xf4f5f8,
  dark: 0x0f1a2e,
  brand: 0xe4002b,
  light: 0xffffff,
  glass: 0x2b4a78,
  metal: 0x9aa3b2,
};

const H = Math.PI / 2;
const box = (d: number[], p: Vec3, c: PartColor, r?: Vec3): Part => ({ s: "box", d, p, c, r });
const cyl = (d: number[], p: Vec3, c: PartColor, r?: Vec3): Part => ({ s: "cyl", d, p, c, r });
const ball = (d: number[], p: Vec3, c: PartColor, r?: Vec3): Part => ({ s: "sphere", d, p, c, r });
const ring = (d: number[], p: Vec3, c: PartColor, r?: Vec3): Part => ({ s: "torus", d, p, c, r });
/** An upright arc centred on its top, for signal waves. */
const wave = (radius: number, y: number): Part => ring([radius, 0.05, Math.PI / 2], [0, y, 0], "brand", [0, 0, Math.PI / 4]);
const lights = (xs: number[], y: number, z: number): Part[] => xs.map((x) => box([0.1, 0.1, 0.05], [x, y, z], "brand"));

export const MODELS = {
  router: [
    box([2.8, 0.55, 1.7], [0, -0.5, 0], "body"),
    box([2.82, 0.12, 1.72], [0, -0.72, 0], "dark"),
    cyl([0.07, 0.09, 1.7], [-1.1, 0.55, -0.75], "dark", [0, 0, 0.16]),
    cyl([0.07, 0.09, 1.7], [1.1, 0.55, -0.75], "dark", [0, 0, -0.16]),
    ...lights([-0.6, -0.35, -0.1, 0.15], -0.45, 0.86),
    wave(0.45, 0.35),
    wave(0.75, 0.35),
  ],
  ont: [
    box([1.5, 2.1, 0.55], [0, 0.1, 0], "body"),
    box([1.8, 0.2, 1], [0, -1.05, 0], "dark"),
    box([1.1, 0.08, 0.05], [0, 0.85, 0.29], "brand"),
    ...lights([-0.45, -0.15, 0.15, 0.45], 0.45, 0.29),
    cyl([0.04, 0.04, 1], [0.55, -0.7, -0.4], "metal", [H, 0, 0]),
  ],
  sim: [
    box([2, 2.7, 0.14], [0, 0, 0], "brand"),
    box([1.1, 0.9, 0.06], [0, -0.35, 0.09], "metal"),
    box([1.14, 0.05, 0.07], [0, -0.35, 0.1], "dark"),
    box([0.05, 0.94, 0.07], [0, -0.35, 0.1], "dark"),
    box([1.2, 0.16, 0.05], [-0.2, 0.9, 0.09], "light"),
    box([0.7, 0.1, 0.05], [-0.45, 0.6, 0.09], "light"),
  ],
  cctv: [
    cyl([0.62, 0.62, 2], [0, 0.35, 0], "body", [H, 0, 0]),
    cyl([0.68, 0.68, 0.18], [0, 0.35, 1], "dark", [H, 0, 0]),
    cyl([0.36, 0.36, 0.1], [0, 0.35, 1.12], "glass", [H, 0, 0]),
    ball([0.14], [0.12, 0.47, 1.15], "light"),
    box([1.05, 0.1, 1.7], [0, 1.05, 0.2], "dark"),
    ball([0.08], [0.4, 0.72, 1.05], "brand"),
    cyl([0.14, 0.14, 0.9], [0, -0.45, -0.35], "metal"),
    box([1, 0.2, 0.9], [0, -0.95, -0.35], "dark"),
  ],
  sensor: [
    cyl([1.15, 1.25, 0.55], [0, -0.5, 0], "body"),
    ball([0.8, H], [0, -0.25, 0], "light"),
    ring([1.18, 0.06], [0, -0.35, 0], "brand", [H, 0, 0]),
    ball([0.12], [0, 0.58, 0], "brand"),
    wave(0.55, 0.5),
    wave(0.9, 0.5),
  ],
  phone: [
    box([2.3, 0.35, 2], [0, -0.7, 0], "body", [0.2, 0, 0]),
    box([0.55, 0.35, 2.05], [-0.75, -0.35, 0], "dark", [0.2, 0, 0]),
    box([1.25, 0.1, 0.65], [0.35, -0.4, -0.55], "glass", [0.2, 0, 0]),
    ...[0, 1, 2].flatMap((row) =>
      [0, 1, 2].map((col) => box([0.26, 0.09, 0.2], [-0.02 + col * 0.38, -0.55 - row * 0.07, 0.1 + row * 0.3], "dark", [0.2, 0, 0]))
    ),
    box([0.26, 0.1, 0.12], [0.74, -0.35, -0.05], "brand", [0.2, 0, 0]),
  ],
  ap: [
    cyl([1.5, 1.5, 0.3], [0, -0.7, 0], "body"),
    cyl([1.15, 1.45, 0.2], [0, -0.46, 0], "light"),
    ring([0.5, 0.05], [0, -0.34, 0], "brand", [H, 0, 0]),
    wave(0.55, -0.2),
    wave(0.9, -0.2),
    wave(1.25, -0.2),
  ],
  cloud: [
    ball([0.75], [-0.75, 0.75, 0], "light"),
    ball([1], [0.15, 1, 0], "light"),
    ball([0.65], [0.95, 0.7, 0], "light"),
    box([1.7, 0.65, 0.9], [0.05, 0.48, 0], "light"),
    ...[-0.55, -1.05, -1.55].flatMap((y) => [box([1.9, 0.4, 1.1], [0, y, 0], "dark"), ...lights([-0.65, -0.45], y, 0.56)]),
  ],
  shield: [
    box([2, 1.4, 0.35], [0, 0.45, 0], "brand"),
    cyl([1, 0.02, 1.2], [0, -0.85, 0], "brand"),
    box([0.22, 0.75, 0.12], [-0.33, 0.12, 0.55], "light", [0, 0, 0.75]),
    box([0.22, 1.3, 0.12], [0.22, 0.34, 0.55], "light", [0, 0, -0.65]),
  ],
  van: [
    box([2.2, 1.35, 1.4], [-0.45, 0.15, 0], "light"),
    box([0.95, 1, 1.4], [1.14, -0.03, 0], "light"),
    box([0.5, 0.45, 1.42], [1.35, 0.2, 0], "glass"),
    box([2.22, 0.25, 1.42], [-0.45, 0, 0], "brand"),
    ...[-1, 1].flatMap((x) => [-0.72, 0.72].map((z) => cyl([0.38, 0.38, 0.25], [x, -0.6, z], "dark", [H, 0, 0]))),
    cyl([0.05, 0.05, 0.5], [-0.8, 1.05, 0], "metal"),
    ball([0.14], [-0.8, 1.35, 0], "brand"),
  ],
} satisfies Record<string, Part[]>;

export type ModelKind = keyof typeof MODELS;

export const isModelKind = (kind: unknown): kind is ModelKind => typeof kind === "string" && Object.hasOwn(MODELS, kind);

/** The same kinds the content files carry (scripts/content/products/*.json). A test keeps them equal. */
export const PRODUCT_MODEL_KIND: Record<string, ModelKind> = {
  P01: "ont", P02: "ont", P03: "ont", P04: "router", P05: "ont", P06: "ont", P07: "sim", P08: "sim", P09: "router",
  P10: "cloud", P11: "cloud", P12: "phone", P13: "phone", P14: "phone", P15: "phone", P16: "cloud", P17: "cloud",
  P18: "cloud", P19: "cloud", P20: "shield", P21: "shield", P22: "ap", P23: "cctv", P24: "sensor", P25: "van",
};
