import "server-only";
import { getAuth } from "./auth/auth";

/**
 * Who a model call counts against: the signed-in user, else the IP. Only used as a rate-limit
 * key (hashed there). The session is read only when a session cookie is present.
 */
export async function aiCaller(headers: Headers, clientIp: string): Promise<string> {
  if (!headers.get("cookie")?.includes("session_token")) return clientIp;
  try {
    const session = await getAuth().api.getSession({ headers });
    return session?.user.id ?? clientIp;
  } catch {
    return clientIp;
  }
}
