import { type NextRequest } from "next/server";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { verifyPath } from "@/lib/verifyContract";
import { notFound, readLimit, RECORD_ID } from "@/server/account/readRoute";
import { requireAccount } from "@/server/auth/session";
import { getProductById } from "@/server/data";
import { logSafe } from "@/server/logSafe";
import { orderTokenFor } from "@/server/orders/orderToken";
import { jsonResponse } from "@/server/routeHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inr = new Intl.NumberFormat("en-IN");
// "Rs", and Latin text only: the image renderer's built-in font would fetch another from the internet.
const money = (paise: number) => `Rs ${inr.format(paise / 100)}`;
const PAID = ["PAID", "CONFIRMED", "INSTALLING", "LIVE"];

const row = { display: "flex", justifyContent: "space-between", fontSize: 26, padding: "8px 0" } as const;

/** The receipt of one paid order, as a PNG, for its owner only. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limited = await readLimit(request);
  if (limited) return limited;
  try {
    const account = await requireAccount(request.headers);
    if (!account.ok) return account.response;
    const { id } = await params;
    const found = RECORD_ID.test(id) ? await account.mine.order(id) : null;
    if (!found || !PAID.includes(found.order.status)) return notFound();
    const { order, items } = found;
    const token = await orderTokenFor(order, items);
    const qr = token ? await QRCode.toDataURL(`${request.nextUrl.origin}${verifyPath(token)}`, { errorCorrectionLevel: "L", margin: 1, width: 360 }) : null;
    const height = 420 + items.length * 52 + (qr ? 420 : 0);

    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "white", color: "#0F1A2E", padding: 48 }}>
          <div style={{ display: "flex", fontSize: 40, fontWeight: 700 }}>Accel Sathi receipt</div>
          <div style={{ display: "flex", fontSize: 22, color: "#B30022", marginTop: 8 }}>Test mode - no real money moved. Demo data.</div>
          <div style={{ ...row, marginTop: 24 }}>
            <span>Order</span>
            <span>{order.id}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", borderTop: "2px solid #E3E6EC", borderBottom: "2px solid #E3E6EC", padding: "12px 0" }}>
            {items.map((i) => (
              <div key={i.id} style={row}>
                <span>
                  {getProductById(i.productId)?.productName ?? i.productId} x {i.qty}
                </span>
                <span>{money(i.unitPaise * i.qty)}/month</span>
              </div>
            ))}
          </div>
          <div style={{ ...row, fontSize: 32, fontWeight: 700 }}>
            <span>Paid (first payment)</span>
            <span>{money(order.totalPaise)}</span>
          </div>
          <div style={{ display: "flex", fontSize: 20, color: "#5B6475" }}>Prices exclude 18% GST.</div>
          <div style={{ display: "flex", fontSize: 20, color: "#5B6475", marginTop: 8 }}>Trace ID: {order.quoteTraceId ?? "-"}</div>
          {qr && (
            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginTop: 24 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- drawn into the PNG on the server */}
              <img src={qr} width={360} height={360} alt="" />
              <div style={{ display: "flex", fontSize: 20, marginTop: 8 }}>Scan to verify this price (/verify)</div>
            </div>
          )}
        </div>
      ),
      { width: 800, height, headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    logSafe.error("Drawing a receipt failed", error);
    return jsonResponse({ ok: false, code: "RECEIPT_UNAVAILABLE" }, 503);
  }
}
