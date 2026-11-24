import "server-only";

import fs from "node:fs";
import path from "node:path";
import type { Product } from "@/domain/catalogue";
import { parseCatalogue } from "@/domain/catalogue";
import type { SpecimenApplicantRecord } from "@/domain/kyc";

export interface GstinRegistryRecord {
  gstin: string;
  legalName: string;
  tradeName: string;
  constitution: string;
  principalPlaceOfBusiness: string;
  state: string;
  city: string;
  registrationDate: string;
  status: "Active" | "Cancelled" | "Suspended" | string;
}

export interface UdyamRegistryRecord {
  udyamNumber: string;
  enterpriseName: string;
  enterpriseType: string;
  majorActivity: string;
  nicDescription: string;
  state: string;
  city: string;
  dateOfRegistration: string;
}

// ── City Tier Mapping (Verified 22 cities) ───────────────────────────────────
const TIER_1_CITIES = new Set([
  "Ahmedabad",
  "Bengaluru",
  "Chennai",
  "Delhi",
  "Hyderabad",
  "Kolkata",
  "Mumbai",
  "Pune",
]);

export function getCityTier(city?: string): number {
  if (!city) return 2;
  const normalized = city.trim();
  for (const t1 of TIER_1_CITIES) {
    if (t1.toLowerCase() === normalized.toLowerCase()) {
      return 1;
    }
  }
  return 2;
}

// ── In-Memory ID-Keyed Lookup Maps ───────────────────────────────────────────
// Loaded once at server startup. No search, list, or export endpoints.
const DATA_DIR = path.resolve(process.cwd(), "src/server/data");

let catalogueMap: Map<string, Product> | null = null;
let gstinMap: Map<string, GstinRegistryRecord> | null = null;
let udyamMap: Map<string, UdyamRegistryRecord> | null = null;
let kycExtractedMap: Map<string, SpecimenApplicantRecord> | null = null;

function ensureDataLoaded() {
  if (!catalogueMap) {
    const rawCat = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "catalogue.json"), "utf8"));
    const products = parseCatalogue(rawCat);
    catalogueMap = new Map<string, Product>();
    for (const p of products) {
      catalogueMap.set(p.productId.toUpperCase(), p);
    }
  }

  if (!gstinMap) {
    const rawGstin: GstinRegistryRecord[] = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "gstin_registry.json"), "utf8")
    );
    gstinMap = new Map<string, GstinRegistryRecord>();
    for (const r of rawGstin) {
      gstinMap.set(r.gstin.toUpperCase(), r);
    }
  }

  if (!udyamMap) {
    const rawUdyam: UdyamRegistryRecord[] = JSON.parse(
      fs.readFileSync(path.join(DATA_DIR, "udyam_registry.json"), "utf8")
    );
    udyamMap = new Map<string, UdyamRegistryRecord>();
    for (const r of rawUdyam) {
      udyamMap.set(r.udyamNumber.toUpperCase(), r);
    }
  }

  if (!kycExtractedMap) {
    const kycPath = path.join(DATA_DIR, "kyc_extracted.json");
    if (fs.existsSync(kycPath)) {
      const rawKyc: Record<string, SpecimenApplicantRecord> = JSON.parse(fs.readFileSync(kycPath, "utf8"));
      kycExtractedMap = new Map<string, SpecimenApplicantRecord>(Object.entries(rawKyc));
    }
  }
}

/**
 * Returns extracted KYC specimen data for a specific synthetic applicant (K01 to K12).
 */
export function getSpecimenKycData(applicantId: string): SpecimenApplicantRecord | null {
  ensureDataLoaded();
  if (!applicantId || typeof applicantId !== "string") return null;
  return kycExtractedMap?.get(applicantId.trim().toUpperCase()) ?? null;
}

/**
 * Returns the whole product catalogue (public price-list data, not a registry of people).
 * Used by the /browse server component. Sorted by product ID.
 */
export function getCatalogue(): Product[] {
  ensureDataLoaded();
  return Array.from(catalogueMap!.values()).sort((a, b) => a.productId.localeCompare(b.productId));
}

/**
 * Returns a product by its exact product ID.
 * Returns null if not found.
 */
export function getProductById(productId: string): Product | null {
  ensureDataLoaded();
  if (!productId || typeof productId !== "string") return null;
  return catalogueMap!.get(productId.trim().toUpperCase()) ?? null;
}

/**
 * Looks up a single GSTIN by exact ID.
 * Returns null if not found.
 */
export function getGstinRecord(gstin: string): GstinRegistryRecord | null {
  ensureDataLoaded();
  if (!gstin || typeof gstin !== "string") return null;
  return gstinMap!.get(gstin.trim().toUpperCase()) ?? null;
}

/**
 * Checks if an exact GSTIN exists in the registry.
 */
export function hasGstinRecord(gstin: string): boolean {
  ensureDataLoaded();
  if (!gstin || typeof gstin !== "string") return false;
  return gstinMap!.has(gstin.trim().toUpperCase());
}

/**
 * Looks up a single Udyam registration by exact ID.
 * Returns null if not found.
 */
export function getUdyamRecord(udyamNumber: string): UdyamRegistryRecord | null {
  ensureDataLoaded();
  if (!udyamNumber || typeof udyamNumber !== "string") return null;
  return udyamMap!.get(udyamNumber.trim().toUpperCase()) ?? null;
}

/**
 * Checks if an exact Udyam registration exists in the registry.
 */
export function hasUdyamRecord(udyamNumber: string): boolean {
  ensureDataLoaded();
  if (!udyamNumber || typeof udyamNumber !== "string") return false;
  return udyamMap!.has(udyamNumber.trim().toUpperCase());
}

/**
 * Resolves multiple products by exact ID for bundle building.
 */
export function getProductsByIds(productIds: string[]): Product[] {
  ensureDataLoaded();
  const list: Product[] = [];
  for (const id of productIds) {
    const p = getProductById(id);
    if (p) list.push(p);
  }
  return list;
}
