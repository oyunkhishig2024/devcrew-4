import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The live office reads this file at run time, so deployments must ship it.
  outputFileTracingIncludes: { "/dashboard/**": ["./office/office_1.json"] },
};

export default nextConfig;
