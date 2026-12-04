import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    '/api/overview': ['./src/data/chucklesome-public-snapshot.json.gz'],
    '/api/overview/[section]': [
      './src/data/chucklesome-console-snapshot.json.gz',
    ],
  },
  async redirects() {
    // This deployment is a public, read-only dashboard in every environment.
    return ['/sign-in', '/forgot-password', '/reset-password'].map(
      (source) => ({
        source,
        destination: '/overview',
        permanent: false,
      })
    )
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
