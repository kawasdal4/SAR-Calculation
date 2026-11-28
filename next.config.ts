import type { NextConfig } from "next";

// Hemat ukuran Vercel Function (paket Hobby: maks 250 MB/function, kuota
// Provisioned Memory 360 GB-hrs). Temuan trace build (nft):
//  - WASM engine Prisma untuk 6 database (cockroachdb/mysql/sqlserver/sqlite/
//    mongodb/postgresql, 2 format) ter-trace ~30 MB/function padahal app pakai
//    library engine .so.node (tanpa driver adapter) — tidak pernah dipakai.
//  - upload/ (47 file referensi IAMSAR, 30+ MB, ter-track di git) dan
//    public/templates (16 MB) ikut ter-trace ke function maps/temp; keduanya
//    diakses via URL statis/CDN, bukan fs server.
//  - 42 file *.map (sourcemap) ikut ke dalam function.
const outputFileTracingExcludes: Record<string, string[]> = {
  "*": [
    "./upload/**",
    "./.uploads/**",
    "./public/**",
    "./tests/**",
    "./docs/**",
    "./tools/**",
    "./scripts/**",
    "./examples/**",
    "./mini-services/**",
    "./cloudflare/**",
    "**/*.map",
    "**/node_modules/@prisma/client/runtime/query_engine_bg*",
    "**/node_modules/@prisma/client/runtime/query_compiler_bg*",
    "**/node_modules/.prisma/client/query_engine_bg*",
    // CLI Prisma hanya dipakai saat build (db push/generate), bukan runtime.
    // CATATAN: bila kelak beralih ke driver adapter/wasm (prisma-client),
    // hapus dua pola query_*_bg* di atas.
    "**/node_modules/prisma/**",
    // Engine Debian hanya tercipta saat build di dev Linux; runtime Vercel
    // memakai rhel-openssl-3.0.x (satu-satunya yang di-generate di sana).
    "**/node_modules/.prisma/client/libquery_engine-debian-openssl-3.0.x.so.node",
  ],
};

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingExcludes,
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
