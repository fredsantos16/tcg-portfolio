import type { NextConfig } from "next";

/**
 * O OpenCV.js (scan) é um build Emscripten que faz `require("fs" | "path" |
 * "crypto")` só quando corre em Node. No browser esses módulos ficam vazios.
 */
const NODE_ONLY_MODULES = ["fs", "path", "crypto"] as const;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cmsassets.rgpub.io",
      },
      {
        protocol: "https",
        hostname: "**.riotgames.com",
      },
    ],
  },
  turbopack: {
    resolveAlias: Object.fromEntries(
      NODE_ONLY_MODULES.map((name) => [name, { browser: "./src/lib/empty-module.ts" }]),
    ),
  },
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        ...Object.fromEntries(NODE_ONLY_MODULES.map((name) => [name, false])),
      };
    }
    return config;
  },
};

export default nextConfig;
