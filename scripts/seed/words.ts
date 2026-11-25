/** Our own word lists for synthetic trade names (faker has no Indian shop-name generator). */
import type { Faker } from "@faker-js/faker";
import type { SegCode } from "./aggregates";

const FIRST = ["Shree", "Sai", "Balaji", "Krishna", "Gupta", "Sharma", "Patel", "Singh", "Rao", "Iyer", "New", "Royal", "Modern", "Anand", "Lakshmi", "Om", "Jai", "Vikas", "Sunrise", "Annapurna"];
const BY_SEGMENT: Record<SegCode, string[]> = {
  micro: ["General Store", "Bakery", "Salon", "Sweets", "Provision Store", "Mobile Point", "Tailors", "Stationers", "Tea Stall", "Medical Hall"],
  prof: ["Dental Care", "Clinic", "Law Chambers", "Associates", "Diagnostics", "Consultancy", "Physiotherapy", "Eye Care", "Architects", "Tax Advisors"],
  multi: ["Retail Mart", "Supermarket", "Distributors", "Super Bazaar", "Trading Co", "Fashion Hub", "Pharmacy Chain", "Foods"],
  mfg: ["Industries", "Engineering Works", "Packaging", "Auto Components", "Plastics", "Textiles", "Tools", "Fabricators"],
};

export function tradeName(f: Faker, segment: SegCode): string {
  return `${f.helpers.arrayElement(FIRST)} ${f.helpers.arrayElement(BY_SEGMENT[segment])}`;
}

/** Short persona-style label for reviews: "Owner, bakery". */
export function ownerLabel(segment: SegCode, f: Faker): string {
  const roles: Record<SegCode, string[]> = {
    micro: ["Owner, bakery", "Owner, kirana store", "Owner, salon", "Owner, sweet shop"],
    prof: ["Doctor, clinic", "Advocate, law chambers", "CA, tax practice"],
    multi: ["Manager, retail chain", "Owner, three-outlet store"],
    mfg: ["Owner, workshop", "Plant manager, packaging unit"],
  };
  return f.helpers.arrayElement(roles[segment]);
}
