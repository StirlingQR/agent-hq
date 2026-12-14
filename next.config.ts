import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Agent HQ runs on your own computer only; no telemetry headers or image optimiser needed.
  poweredByHeader: false,
};

export default nextConfig;
