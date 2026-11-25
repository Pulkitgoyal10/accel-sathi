import { makeConfig, type SeedConfig } from "./config";
import { buildContent } from "./mongo-docs";
import { buildEvents } from "./events";
import { buildHandoffs } from "./handoffs";
import { buildKyc } from "./kyc";
import { buildNotifications } from "./notifications";
import { buildOrders } from "./orders";
import { buildPayments } from "./payments";
import { buildProfiles } from "./profiles";
import { buildQuotes } from "./quotes";
import { buildUsers } from "./users";

/** Everything the seed will write, built in memory. Deterministic for a given config. */
export function buildWorld(cfg: SeedConfig = makeConfig()) {
  const profiles = buildProfiles(cfg);
  const u = buildUsers(cfg, profiles);
  const q = buildQuotes(cfg, profiles);
  const o = buildOrders(cfg, profiles);
  const payments = buildPayments(cfg, o.meta);
  const notifications = buildNotifications(cfg, o.meta, q.meta, q.quotes);
  const kyc = buildKyc(cfg, profiles);
  const handoffs = buildHandoffs(cfg, profiles);
  const events = buildEvents(cfg);
  const mongo = buildContent(cfg, kyc.extractions);
  return {
    cfg,
    profiles,
    users: u.users,
    businessProfiles: u.businessProfiles,
    consents: u.consents,
    savedQuotes: q.quotes,
    quoteMeta: q.meta,
    orders: o.orders,
    orderItems: o.items,
    orderEvents: o.events,
    orderMeta: o.meta,
    payments,
    notifications,
    kycCases: kyc.cases,
    auditLog: kyc.audit,
    handoffs,
    events,
    mongo,
  };
}
export type World = ReturnType<typeof buildWorld>;
