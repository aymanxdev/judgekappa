import type { NextConfig } from 'next';

// SITE_BASE_PATH lets the export live under a sub path (a GitHub project
// site at /judgekappa/). Leave it unset for a custom domain.
const basePath = process.env.SITE_BASE_PATH?.replace(/\/+$/, '') || '';

const nextConfig: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  poweredByHeader: false,
  ...(basePath ? { basePath, assetPrefix: basePath } : {}),
};

export default nextConfig;
