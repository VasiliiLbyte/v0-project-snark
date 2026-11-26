/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  async redirects() {
    return [{ source: '/shop-remarks', destination: '/workspace/shop-remarks', permanent: false }]
  },
}

export default nextConfig
