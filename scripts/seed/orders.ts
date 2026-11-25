import type * as s from "../../src/server/db/schema";
import { computeTrackerTimeline } from "../../src/domain/tracker";
import { cancelReasons, installBands } from "./aggregates";
import { count, DAY_MS, HISTORY_DAYS, VOLUMES, type SeedConfig } from "./config";
import { priceForOrThrow, type Priced } from "./pricing";
import type { SeedProfile } from "./profiles";
import { allocate, fakerFor, pad, pickWeighted, pin } from "./rng";
import type { OrderStatus as Status } from "./types";

type Order = typeof s.orders.$inferInsert;
type OrderItem = typeof s.orderItems.$inferInsert;
type OrderEvent = typeof s.orderEvents.$inferInsert;

/** Spec: LIVE 55%, INSTALLING 12%, CONFIRMED 8%, PAID 5%, PENDING 3%, CANCELLED 17%. */
export const STATUS_WEIGHTS: ReadonlyArray<readonly [Status, number]> = [
  ["LIVE", 55],
  ["INSTALLING", 12],
  ["CONFIRMED", 8],
  ["PAID", 5],
  ["PENDING", 3],
  ["CANCELLED", 17],
];

/** How old (in days) an order of each status can be. Keeps the tracker believable. */
const AGE_RANGE: Record<Status, [number, number]> = {
  PENDING: [0, 3],
  PAID: [0, 10],
  CONFIRMED: [1, 14],
  INSTALLING: [2, 25],
  LIVE: [3, HISTORY_DAYS - 1],
  CANCELLED: [0, HISTORY_DAYS - 1],
};

export interface OrderMeta {
  id: string;
  index: number;
  profile: SeedProfile;
  priced: Priced;
  status: Status;
  createdAt: Date;
  installDays: number;
  cancelReason: string | null;
  persona: "kavya" | "anita" | null;
}
export interface OrdersOut {
  orders: Order[];
  items: OrderItem[];
  events: OrderEvent[];
  meta: OrderMeta[];
}

/** Mon-Sat busy, Sunday quiet, plus a +35% festive window (days 20-26 before today). */
export function dayWeight(cfg: SeedConfig, age: number): number {
  const d = new Date(cfg.today.getTime() - age * DAY_MS);
  const weekday = d.getUTCDay() === 0 ? 0.35 : 1;
  const festive = age >= 20 && age <= 26 ? 1.35 : 1;
  return weekday * festive;
}

export function buildOrders(cfg: SeedConfig, profiles: SeedProfile[]): OrdersOut {
  const f = fakerFor(cfg.seed, "orders");
  const n = count(cfg, VOLUMES.orders);
  const pinned = new Set<number>();
  const statuses = allocate(f, n, STATUS_WEIGHTS);
  pin(statuses, 0, "LIVE", pinned); // Dr. Kavya's live order
  pin(statuses, 1, "PENDING", pinned); // Anita's order with a failed payment

  const kavya = profiles.find((p) => p.persona === "kavya")!;
  const anita = profiles.find((p) => p.persona === "anita")!;
  const regPool = profiles.filter((p) => p.registered && !p.persona);
  const otherPool = profiles.filter((p) => !p.registered);
  const registeredFlags = allocate(f, n, [[true, 0.75], [false, 0.25]] as const);

  const orders: Order[] = [];
  const items: OrderItem[] = [];
  const events: OrderEvent[] = [];
  const meta: OrderMeta[] = [];

  for (let i = 0; i < n; i++) {
    const status = statuses[i];
    const persona = i === 0 ? ("kavya" as const) : i === 1 ? ("anita" as const) : null;
    const profile =
      persona === "kavya"
        ? kavya
        : persona === "anita"
          ? anita
          : f.helpers.arrayElement(registeredFlags[i] && regPool.length ? regPool : otherPool.length ? otherPool : regPool);
    const priced = priceForOrThrow(profile, f);

    const band = pickWeighted(f, installBands.map((b) => [b, b.weight] as const));
    let installDays = f.number.int({ min: band.min, max: band.max });

    // Age: weighted by the weekday/festive pattern inside the status's feasible window.
    const [loBase, hi] = AGE_RANGE[status];
    const lo = status === "LIVE" ? Math.max(loBase, Math.min(installDays, hi)) : loBase;
    const ages = Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
    let age = pickWeighted(f, ages.map((a) => [a, dayWeight(cfg, a)] as const));
    if (persona === "kavya") {
      age = 40;
      installDays = 7;
    }
    if (persona === "anita") age = 0;

    const minutes = f.number.int({ min: 210, max: 870 }); // 09:00-20:00 IST, as UTC minutes
    const createdAt = new Date(cfg.today.getTime() - age * DAY_MS + minutes * 60_000);
    const id = `ord_${pad(i)}`;
    const reason = status === "CANCELLED" ? pickWeighted(f, cancelReasons) : null;

    orders.push({
      id,
      userId: profile.userId,
      idempotencyKey: `seed-idem-${pad(i)}`,
      status,
      totalPaise: priced.totalPaise,
      quoteTraceId: `seed-trace-${pad(i)}`,
      cancelReason: reason,
      expiresAt: status === "PENDING" ? new Date(createdAt.getTime() + DAY_MS) : null,
      createdAt,
      source: "seed",
    });
    priced.items.forEach((it, k) =>
      items.push({ id: `${id}_i${k}`, orderId: id, productId: it.productId, qty: it.qty, unitPaise: it.unitPaise, source: "seed" })
    );

    // Timeline from the real tracker rules; the LIVE time follows the install-day bands.
    const tl = computeTrackerTimeline(priced.bundle, createdAt);
    const dayOf = (stage: string) => tl.milestones.find((m) => m.stageId === stage)!.expectedDateIso;
    const atDay = (iso: string, jitter: number) => new Date(new Date(`${iso}T00:00:00Z`).getTime() + (minutes + jitter) * 60_000);
    const step = (st: Status, at: Date, src: "system" | "sim", k: string) =>
      events.push({ id: `${id}_e${k}`, orderId: id, status: st, at, eventSource: src, source: "seed" });

    step("PENDING", createdAt, "system", "0");
    if (status === "CANCELLED") {
      // Half of the cancellations happen after payment (always when the reason is a failed first payment).
      if (reason === "First payment failed" || f.number.float() < 0.5)
        step("PAID", new Date(createdAt.getTime() + 20 * 60_000), "system", "1");
      const room = Math.max(60_000, cfg.today.getTime() + DAY_MS - createdAt.getTime() - 1000);
      step("CANCELLED", new Date(createdAt.getTime() + Math.min(f.number.int({ min: 1, max: 5 }) * DAY_MS, room)), "system", "9");
    } else if (status !== "PENDING") {
      step("PAID", new Date(createdAt.getTime() + f.number.int({ min: 3, max: 30 }) * 60_000), "system", "1");
      if (status !== "PAID") step("CONFIRMED", atDay(dayOf("docs_verified"), 60), "sim", "2");
      if (status === "INSTALLING" || status === "LIVE") step("INSTALLING", atDay(dayOf("install_booked"), 90), "sim", "3");
      if (status === "LIVE") step("LIVE", new Date(createdAt.getTime() + installDays * DAY_MS), "sim", "4");
    }
    meta.push({ id, index: i, profile, priced, status, createdAt, installDays, cancelReason: reason, persona });
  }
  return { orders, items, events, meta };
}
