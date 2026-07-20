/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  staticPageGenerationTimeout: 180,
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "in-maa-1.linodeobjects.com",
      },
      {
        protocol: "https",
        hostname: "cdn.laptopex.com",
      },
    ],
  },
};

export default nextConfig;
