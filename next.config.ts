import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // クリックジャッキング対策：ほかのサイトがこのアプリを枠（iframe）に埋め込んで表示できないようにする。
  // X-Frame-Options は古いブラウザ向け、frame-ancestors は今のブラウザ向け（同じ意味）
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
        ],
      },
    ];
  },
};

export default nextConfig;
