import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The optional MakeMyTrip browser provider imports these at runtime. They
  // stay external so a normal build never needs them installed.
  serverExternalPackages: ["playwright-core", "@sparticuz/chromium"],
};

export default nextConfig;
