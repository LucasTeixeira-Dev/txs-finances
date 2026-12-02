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
  // @resvg/resvg-js: desenha os gráficos como PNG para o xlsx (binário nativo, também fora do bundle)
  serverExternalPackages: ["exceljs", "@resvg/resvg-js"],
  // A fonte dos gráficos do xlsx é lida do disco na hora: precisa ir junto no deploy da rota de exportação
  outputFileTracingIncludes: {
    "/exportar/arquivo": ["./node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf", "./node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf"],
  },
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
