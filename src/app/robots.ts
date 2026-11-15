import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      // Disallow all search crawlers by default for this private hackathon demo with synthetic data
      disallow: "/",
    },
  };
}
