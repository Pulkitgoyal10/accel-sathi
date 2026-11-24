import fs from "node:fs";
import path from "node:path";

function parseCsv(content: string): string[][] {
  const lines = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim().split("\n");
  return lines.map(line => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  });
}

const ROOT = path.resolve(import.meta.dirname, "..");
const RAW_DIR = path.join(ROOT, "data", "raw");
const OUT_DIR = path.join(ROOT, "src", "server", "data");

fs.mkdirSync(OUT_DIR, { recursive: true });

// Substitutable products share a slot; a category-mode bundle takes one per slot.
// Unlisted products default to their own productId (standalone).
const SLOT_BY_PRODUCT: Record<string, string> = {
  P01: "broadband", P02: "broadband", P03: "broadband", P04: "broadband", P05: "broadband", P06: "broadband",
  P07: "mobile", P08: "mobile", P09: "failover", P10: "sdwan", P11: "static_ip", P12: "telephony",
  P13: "tollfree", P14: "sms", P15: "whatsapp", P16: "email", P17: "backup", P18: "website",
  P19: "pos", P20: "endpoint", P21: "firewall", P22: "wifi", P23: "cctv", P24: "iot", P25: "fleet",
};

// 1. Build catalogue.json
const catRows = parseCsv(fs.readFileSync(path.join(RAW_DIR, "product_catalogue.csv"), "utf8")).slice(1);
const catalogue = catRows.map(row => {
  const [
    productId,
    category,
    productName,
    description,
    unit,
    priceMin,
    priceMax,
    setupFee,
    minContract,
    tiersStr,
    minEmp,
    minSites,
    reqGstin,
    reqOneOf,
    installDays,
    segmentsStr,
  ] = row;

  return {
    productId,
    category,
    productName,
    description,
    unit,
    priceMinInrPerMonth: Number(priceMin),
    priceMaxInrPerMonth: Number(priceMax),
    oneTimeSetupInr: Number(setupFee),
    minContractMonths: Number(minContract),
    availableCityTiers: tiersStr.split(";").map(s => Number(s.trim())),
    minEmployees: Number(minEmp),
    minSites: Number(minSites),
    requiresGstin: reqGstin.trim().toUpperCase() === "Y",
    requiresOneOf: reqOneOf ? reqOneOf.split("|").map(s => s.trim()).filter(Boolean) : [],
    typicalInstallDays: Number(installDays),
    targetSegments: segmentsStr.split(";").map(s => s.trim()).filter(Boolean),
    slot: SLOT_BY_PRODUCT[productId] ?? productId,
  };
});

fs.writeFileSync(path.join(OUT_DIR, "catalogue.json"), JSON.stringify(catalogue, null, 2));
console.log(`✅ Wrote ${catalogue.length} products to src/server/data/catalogue.json`);

// 2. Build gstin_registry.json
const gstinRows = parseCsv(fs.readFileSync(path.join(RAW_DIR, "mock_gstin_registry.csv"), "utf8")).slice(1);
const gstinRegistry = gstinRows.map(row => {
  const [gstin, legalName, tradeName, constitution, principalPlaceOfBusiness, state, registrationDate, status] = row;
  const addrParts = principalPlaceOfBusiness.split(",").map(s => s.trim());
  const city = addrParts.length >= 2 ? addrParts[addrParts.length - 2] : "";

  return {
    gstin,
    legalName,
    tradeName,
    constitution,
    principalPlaceOfBusiness,
    state,
    city,
    registrationDate,
    status, // "Active" | "Cancelled" | "Suspended"
  };
});

fs.writeFileSync(path.join(OUT_DIR, "gstin_registry.json"), JSON.stringify(gstinRegistry, null, 2));
console.log(`✅ Wrote ${gstinRegistry.length} GSTIN records to src/server/data/gstin_registry.json`);

// 3. Build udyam_registry.json
const udyamRows = parseCsv(fs.readFileSync(path.join(RAW_DIR, "mock_udyam_registry.csv"), "utf8")).slice(1);
const udyamRegistry = udyamRows.map(row => {
  const [udyamNumber, enterpriseName, enterpriseType, majorActivity, nicDescription, state, city, dateOfRegistration] = row;
  return {
    udyamNumber,
    enterpriseName,
    enterpriseType,
    majorActivity,
    nicDescription,
    state,
    city,
    dateOfRegistration,
  };
});

fs.writeFileSync(path.join(OUT_DIR, "udyam_registry.json"), JSON.stringify(udyamRegistry, null, 2));
console.log(`✅ Wrote ${udyamRegistry.length} Udyam records to src/server/data/udyam_registry.json`);
