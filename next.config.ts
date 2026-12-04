import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

const buildCsp = (frameAncestors: string) => [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://server.arcgisonline.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  `frame-ancestors ${frameAncestors}`,
].join("; ");

const securityHeaders = [
  {
    key: "Content-Security-Policy",
    value: buildCsp("'none'"),
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "DENY",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), geolocation=(self), microphone=(), browsing-topics=()",
  },
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  devIndicators: false,
  cacheComponents: true,
  // Hosting mematikan proses Node anak yang dipakai Turbopack untuk memproses CSS (build gagal),
  // jadi loader dijalankan di worker thread. Pada Node >= 24.13.1 Next kembali ke proses anak.
  experimental: { turbopackPluginRuntimeStrategy: "workerThreads" },
  // Berkas migrasi dibaca saat server menyala, jadi harus ikut ke output standalone
  outputFileTracingIncludes: { "/*": ["./drizzle/**/*"] },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
      {
        // Pratinjau PDF memakai iframe dari situs sendiri
        source: "/api/files/:path*",
        headers: [
          { key: "Content-Security-Policy", value: buildCsp("'self'") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
