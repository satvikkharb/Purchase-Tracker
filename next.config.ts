import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Headless Chromium for the scraper fallback must not be bundled.
  serverExternalPackages: ["@sparticuz/chromium", "playwright-core"],
  outputFileTracingIncludes: {
    "/api/**": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/p/[id]": ["./node_modules/@sparticuz/chromium/bin/**"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
