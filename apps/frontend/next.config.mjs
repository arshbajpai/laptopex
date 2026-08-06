/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  staticPageGenerationTimeout: 180,
  skipTrailingSlashRedirect: true,
  eslint: { ignoreDuringBuilds: true },
  typescript: { ignoreBuildErrors: true },
  // Staging previews under /test/ carry a hard noindex at the HTTP layer as well as
  // in the page metadata, so nothing there can leak into an index even if a crawler
  // reaches the URL directly (robots.txt Disallow stops a crawl but not indexing of
  // a URL discovered elsewhere — the header is what actually forecloses that).
  async headers() {
    return [
      {
        source: "/test/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet" }],
      },
    ];
  },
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
