import type { NextConfig } from 'next'

// Static export. NEXT_PUBLIC_BASE_PATH = sub-path when hosted under one (e.g. "/lecture-dub" on GitHub Pages).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined

const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  basePath,
}

export default config
