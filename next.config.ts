import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The dev-mode "N" badge sits in the bottom-left corner, exactly over the
  // Speak button, and swallows taps when testing on a phone with `npm run dev`.
  devIndicators: false,
};

export default nextConfig;
