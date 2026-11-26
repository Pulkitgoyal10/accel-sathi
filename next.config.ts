import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // V2b: the old GST-free list is now the products page with its "No GSTIN needed" filter on.
  async redirects() {
    return [{ source: "/browse", destination: "/products?nogstin=1", permanent: false }];
  },
  images: {
    formats: ["image/avif", "image/webp"],
  },
  outputFileTracingIncludes: {
    "/**": [
      "./src/server/data/**",
      "./src/server/specimens/**",
    ],
  },
  outputFileTracingExcludes: {
    "/**": [
      "./data/raw/**",
      "./source/**",
      "./smb_leads.csv",
    ],
  },
};

export default nextConfig;
