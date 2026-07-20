/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  staticPageGenerationTimeout: 180,
  skipTrailingSlashRedirect: true,
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  async rewrites() {
    const adminInternalBaseUrl = String(
      process.env.ADMIN_INTERNAL_BASE_URL || "http://127.0.0.1:3004",
    ).replace(/\/+$/, "");

    return [
      {
        source: "/api/admin/:path*",
        destination: `${adminInternalBaseUrl}/api/admin/:path*`,
      },
    ];
  },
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
