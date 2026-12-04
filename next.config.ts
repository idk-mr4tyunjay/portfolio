import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  images: {
    localPatterns: [
      { pathname: "/**", search: "" },
      { pathname: "/studio/poster.webp", search: "?v=window-3" },
    ],
  },
};

export default nextConfig;
