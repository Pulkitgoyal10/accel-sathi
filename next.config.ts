import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  outputFileTracingIncludes: {
    "/api/**/*": [
      "./src/server/data/**",
      "./src/server/specimens/**",
    ],
  },
};

export default nextConfig;
