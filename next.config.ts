import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Só no `next dev`: libera abrir pelo IP da rede local (ex.: testar no celular em http://192.168.x.x:3000).
  // Sem isso, o Next bloqueia os scripts de dev e a página fica sem interação.
  allowedDevOrigins: ["192.168.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
  // Geração de xlsx no Route Handler de exportação: usa recursos do Node, fica fora do bundle
  // (o @react-pdf/renderer o Next já deixa de fora sozinho)
  serverExternalPackages: ["exceljs"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
