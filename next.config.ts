import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nur das Docker-Image braucht die abgespeckte Ausgabe; `npm start` arbeitet ohne sie.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  async headers() {
    return [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }];
  },
};

export default nextConfig;
