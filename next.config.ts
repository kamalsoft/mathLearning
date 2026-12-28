import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  turbopack: { root: path.resolve(__dirname) },
  // better-sqlite3 is a native module; it must be loaded by Node, not bundled.
  serverExternalPackages: ["better-sqlite3"],
};

export default nextConfig;
