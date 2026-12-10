import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  agentRules: false,
  transpilePackages: ['@stayhub/ui'],
  experimental: { agentUpgrade: false },
};

export default nextConfig;
