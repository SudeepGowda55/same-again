import type { NextConfig } from "next";

const API_URL = process.env.API_URL ?? "http://localhost:8791";

const nextConfig: NextConfig = {
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },
  async rewrites() {
    return [
      { source: "/api/voice/:path*", destination: `${API_URL}/voice/:path*` },
      { source: "/api/mcp", destination: `${API_URL}/mcp` },
    ];
  },
};

export default nextConfig;
