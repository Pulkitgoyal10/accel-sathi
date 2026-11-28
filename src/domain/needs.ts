/**
 * src/domain/needs.ts
 * Turns a need (a button ID, a word the model returned, or a catalogue category) into the
 * catalogue's own category names. The rules engine matches those exactly. Pure TypeScript.
 */

const BY_WORD: ReadonlyArray<[RegExp, string]> = [
  [/connectivity|fibre|fiber|broadband|internet|wifi|wi-fi|mobile|\bsim\b/, "Connectivity"],
  [/communication|calling|landline|voice|telephony|\bsms\b|whatsapp/, "Communication"],
  [/cloud|productivity|software|backup|email|website|billing|\bpos\b/, "Cloud & Productivity"],
  [/\bsecurity\b|firewall|antivirus|endpoint/, "Security"],
  [/\biot\b|physical|cctv|camera|machine|fleet/, "IoT & Physical"],
];

/** Never empty: with nothing recognised, the bundle starts from connectivity. */
export function needCategories(needs: readonly string[]): string[] {
  const out = new Set<string>();
  for (const need of needs) {
    const lower = need.toLowerCase();
    const exact: Record<string, string> = { "cloud & productivity": "Cloud & Productivity", "iot & physical": "IoT & Physical" };
    if (exact[lower]) {
      out.add(exact[lower]);
      continue;
    }
    for (const [re, category] of BY_WORD) if (re.test(lower)) out.add(category);
  }
  return out.size > 0 ? [...out] : ["Connectivity"];
}
