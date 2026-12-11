import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/api/overview': ['./src/data/chucklesome-public-snapshot.json.gz'],
    '/api/overview/[section]': [
      './src/data/chucklesome-console-snapshot.json.gz',
    ],
  },
  async redirects() {
    return ['terms-of-service', 'privacy-policy'].map((slug) => ({
      source: '/' + slug,
      destination: 'https://www.crackd.ai/' + slug,
      permanent: false,
    }))
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.crackd.ai',
        port: '',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'images.almostcrackd.ai',
        port: '',
        pathname: '/**',
      },
    ],
  },
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
}

export default nextConfig
