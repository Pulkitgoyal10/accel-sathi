import type { Metadata } from "next";
import { getCatalogue } from "@/server/data";
import { splitByGstin } from "@/domain/browse";
import { BrowseList } from "@/components/browse/BrowseList";
import { BrowseHeader } from "@/components/browse/BrowseHeader";

export const metadata: Metadata = {
  title: "Browse without the form · Accel Sathi",
};

// Server component: the catalogue is read and split on the server by the R_GSTIN rule.
// No API route is added, so no new public endpoint exists.
export default function BrowsePage() {
  const { total, available, needGstin } = splitByGstin(getCatalogue());

  return (
    <div className="container py-6 sm:py-8 max-w-4xl space-y-5 pb-24">
      <BrowseHeader />
      <BrowseList total={total} available={available} needGstin={needGstin} />
    </div>
  );
}
