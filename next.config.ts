import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained server bundle for Docker (see Dockerfile). Keeps the production
  // image small and avoids shipping the whole node_modules tree.
  output: "standalone",
  poweredByHeader: false,
  images: {
    // Uploaded media is served by our own route handler with on-the-fly resizing.
    // No third-party image host is allowed: everything is self-hosted.
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
