/** Nested translation JSON to "a.b.c" keys. */
export function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const res: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === "object" && v !== null && !Array.isArray(v)) {
      Object.assign(res, flatten(v as Record<string, unknown>, full));
    } else if (typeof v === "string") {
      res[full] = v;
    }
  }
  return res;
}
