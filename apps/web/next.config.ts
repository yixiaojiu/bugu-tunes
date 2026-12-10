import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 纯静态站：每首曲子在构建时生成独立页面，部署到任意静态托管。
  output: "export",
  transpilePackages: ["@bugu-tunes/shared"],
};

export default nextConfig;
