/** The countdown shows the signed quote token's own expiry. Reading it here verifies nothing. */
export function quoteExpiryMs(token: string): number | null {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(payload)) as { exp?: unknown };
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
}

/** "1:54:20", or null once the time is up. */
export function formatRemaining(ms: number): string | null {
  const total = Math.floor(ms / 1000);
  if (total <= 0) return null;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${Math.floor(total / 3600)}:${two(Math.floor((total % 3600) / 60))}:${two(total % 60)}`;
}
