/** Web push in the browser. Every call is best effort: nothing else depends on push working. */
import { pushStatusSchema } from "@/lib/notificationContract";

export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

export async function fetchPushStatus() {
  try {
    const res = await fetch("/api/account/push", { cache: "no-store" });
    const parsed = pushStatusSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const post = (body: unknown) => fetch("/api/account/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export type EnableOutcome = "on" | "denied" | "failed";

/** Asks the browser for permission, so it must be called from the visitor's own tap. */
export async function enablePush(publicKey: string): Promise<EnableOutcome> {
  try {
    if ((await Notification.requestPermission()) !== "granted") return "denied";
    await navigator.serviceWorker.register("/sw.js");
    const registration = await navigator.serviceWorker.ready;
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) }));
    const res = await post({ op: "subscribe", consent: true, subscription: subscription.toJSON() });
    return res.ok ? "on" : "failed";
  } catch {
    return "failed";
  }
}

/** On sign-out and when the notifications consent is switched off, so this device stops receiving. */
export async function disablePush(): Promise<void> {
  try {
    if (!pushSupported()) return;
    const registration = await navigator.serviceWorker.getRegistration("/sw.js");
    const subscription = await registration?.pushManager.getSubscription();
    if (!subscription) return;
    await post({ op: "unsubscribe", endpoint: subscription.endpoint }).catch(() => undefined);
    await subscription.unsubscribe();
  } catch {
    // The server removes subscriptions on withdrawal and deletion whatever happens here.
  }
}
