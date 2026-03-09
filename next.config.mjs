/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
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
