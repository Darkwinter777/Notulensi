import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  serverExternalPackages: ["@resvg/resvg-js"],
  // Font lokal untuk render PNG (satori) dibaca via fs, jadi harus ikut dibundel.
  // Dipakai endpoint ekspor, webhook Telegram dan Server Action publish (route halaman), ~70 KB.
  outputFileTracingIncludes: { "/**": ["./assets/fonts/**"] },
}

export default nextConfig
