import path from "node:path";
import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";

// Load one .env.local at the repo root.
const root = path.resolve(process.cwd(), "../..");
// forceReload: Next already loaded env from the app folder and would return that cached result
loadEnvConfig(root, process.env.NODE_ENV !== "production", undefined, true);

const nextConfig: NextConfig = {
  transpilePackages: ["@ctcd/core", "@ctcd/ui"],
  serverExternalPackages: ["pg", "nodemailer"],
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
};

export default nextConfig;
