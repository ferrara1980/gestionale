import type { NextConfig } from "next";

/**
 * Configurazione pronta per Vercel.
 * Il registro è su Supabase. Il file locale non è più la fonte dei dati.
 *
 * Non impostare `output: "export"`: la scheda spedizione è una route dinamica
 * e Vercel deve eseguire il server Next, non un sito statico.
 */
const noStore = "no-cache, no-store, must-revalidate";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  serverExternalPackages: ["pdfjs-dist"],
  // Un allegato arriva intero. Senza questo tetto Next ne tiene solo i primi 10 MB
  // e il salvataggio si interrompe a metà.
  experimental: {
    proxyClientMaxBodySize: "32mb",
  },
  async headers() {
    return [
      {
        source: "/((?!_next/static|_next/image).*)",
        headers: [{ key: "Cache-Control", value: "max-age=0, must-revalidate" }],
      },
      {
        source: "/index.html",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      {
        source: "/(.*).json",
        headers: [{ key: "Cache-Control", value: noStore }],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Cache-Control", value: noStore },
          { key: "CDN-Cache-Control", value: "no-store" },
          { key: "Vercel-CDN-Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
