import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  images: {
    unoptimized: true,
  },
  transpilePackages: ['@pragya/shared', '@pragya/api'],
  async rewrites() {
    return [
      {
        source: '/@:handle',
        destination: '/',
      },
      {
        source: '/@:handle/',
        destination: '/',
      },
    ];
  },
};

export default nextConfig;
