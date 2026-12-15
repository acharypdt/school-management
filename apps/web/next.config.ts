import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The app is a client-rendered dashboard; static export is the cheapest and
  // most reliable deployment target for Cloudflare Pages.
  output: 'export',
  trailingSlash: true,
  images: {
    unoptimized: true,
  },
  transpilePackages: ['@pragya/shared'],
};

export default nextConfig;
