import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The site does not use next/image, so it needs no server-side image
  // optimization. Turning it off keeps the image optimizer endpoint and its
  // sharp/libvips code path out of the request surface.
  images: { unoptimized: true },
  // `next dev` would otherwise write its own instructions into AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
