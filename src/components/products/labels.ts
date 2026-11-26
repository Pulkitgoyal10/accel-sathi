/** Translation keys for catalogue values. A new category or unit fails the labels test until added. */
export const CATEGORY_KEYS: Record<string, string> = {
  Connectivity: "products.cat.connectivity",
  Communication: "products.cat.communication",
  "Cloud & Productivity": "products.cat.cloud",
  Security: "products.cat.security",
  "IoT & Physical": "products.cat.iot",
};

export const UNIT_KEYS: Record<string, string> = {
  "per site": "products.unit.site",
  "per line": "products.unit.line",
  "per IP": "products.unit.ip",
  "per channel": "products.unit.channel",
  "per number": "products.unit.number",
  "per pack": "products.unit.pack",
  "per account": "products.unit.account",
  "per user": "products.unit.user",
  "per counter": "products.unit.counter",
  "per device": "products.unit.device",
  "per camera": "products.unit.camera",
  "per vehicle": "products.unit.vehicle",
};

export const SEGMENT_KEYS = {
  micro: "products.segment.micro",
  prof: "products.segment.prof",
  multi: "products.segment.multi",
  mfg: "products.segment.mfg",
} as const;

export const categoryKey = (category: string) => CATEGORY_KEYS[category] ?? category;
export const unitKey = (unit: string) => UNIT_KEYS[unit] ?? unit;
