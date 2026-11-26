import "server-only";
import { randomUUID } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { CartEntry } from "@/domain/cart";
import { getRedis } from "../redis";

/**
 * A guest's cart: product IDs and quantities under a random ID, nothing about the person. It lives
 * in Redis for 7 days after the last change. Without Redis (local runs, tests) it is kept in this
 * server's memory. If Redis is configured but failing, the error reaches the caller: a change is
 * never reported as stored when it was not.
 */
export const GUEST_CART_COOKIE = "sathi_cart";
export const GUEST_CART_TTL_SECONDS = 7 * 24 * 60 * 60;
const keyOf = (guestId: string) => `cart:${guestId}`;

const storedSchema = z.array(z.object({ productId: z.string().regex(/^P\d{2}$/), qty: z.number().int().min(1) })).max(30);

const memory = new Map<string, { value: string; expiresAt: number }>();

export function readGuestId(request: NextRequest): string | undefined {
  const raw = request.cookies.get(GUEST_CART_COOKIE)?.value;
  return raw && z.string().uuid().safeParse(raw).success ? raw : undefined;
}

export const newGuestId = () => randomUUID();

export function setGuestCookie(response: NextResponse, guestId: string): void {
  response.cookies.set(GUEST_CART_COOKIE, guestId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: GUEST_CART_TTL_SECONDS,
  });
}

export function clearGuestCookie(response: NextResponse): void {
  response.cookies.set(GUEST_CART_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
}

export async function readGuestCart(guestId: string): Promise<CartEntry[]> {
  const redis = getRedis();
  let raw: unknown;
  if (redis) raw = await redis.get(keyOf(guestId));
  else {
    const hit = memory.get(keyOf(guestId));
    raw = hit && hit.expiresAt > Date.now() ? hit.value : null;
  }
  if (raw === null || raw === undefined) return [];
  try {
    // Upstash parses JSON itself; other clients hand back the string.
    const parsed = storedSchema.safeParse(typeof raw === "string" ? JSON.parse(raw) : raw);
    return parsed.success ? parsed.data.map((e) => ({ ...e, savedForLater: false })) : [];
  } catch {
    return [];
  }
}

export async function writeGuestCart(guestId: string, entries: readonly CartEntry[]): Promise<void> {
  if (entries.length === 0) return deleteGuestCart(guestId);
  const value = JSON.stringify(entries.map((e) => ({ productId: e.productId, qty: e.qty })));
  const redis = getRedis();
  if (redis) await redis.set(keyOf(guestId), value, { ex: GUEST_CART_TTL_SECONDS });
  else memory.set(keyOf(guestId), { value, expiresAt: Date.now() + GUEST_CART_TTL_SECONDS * 1000 });
}

export async function deleteGuestCart(guestId: string): Promise<void> {
  const redis = getRedis();
  if (redis) await redis.del(keyOf(guestId));
  else memory.delete(keyOf(guestId));
}
