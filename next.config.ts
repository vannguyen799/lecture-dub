import type { NextConfig } from 'next'

/** Static export: the whole site (player + content + dub audio) is plain files, host anywhere. */
const config: NextConfig = {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
}

export default config
