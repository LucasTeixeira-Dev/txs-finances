import type { NextConfig } from "next";

/**
 * Cabeçalhos de segurança em todas as páginas.
 * - frame-ancestors / X-Frame-Options: ninguém abre o app dentro de um iframe de outro site (clickjacking).
 * - base-uri, object-src, form-action: fecham truques comuns de injeção sem mexer nos scripts do Next.
 * - Permissions-Policy: câmera, microfone e localização desligados. A biometria (passkey) não é afetada.
 */
const CABECALHOS_SEGURANCA = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: CABECALHOS_SEGURANCA }];
  },
  // Endereços antigos continuam funcionando (favoritos e links salvos) depois da reorganização do menu.
  // Temporários (307): o navegador não guarda o desvio para sempre, caso o menu mude de novo.
  async redirects() {
    return [
      { source: "/exportar", destination: "/configuracoes/exportar", permanent: false },
      { source: "/exportar/arquivo", destination: "/configuracoes/exportar/arquivo", permanent: false },
      { source: "/entrada-mensal", destination: "/contas", permanent: false },
      { source: "/contas/mensais", destination: "/contas/pagar", permanent: false },
      { source: "/orcamento", destination: "/planejamento", permanent: false },
      { source: "/gastos-mensais", destination: "/planejamento", permanent: false },
      { source: "/previstos", destination: "/planejamento/caixinhas", permanent: false },
    ];
  },
  // Só no `next dev`: libera abrir pelo IP da rede local (ex.: testar no celular em http://192.168.x.x:3000).
  // Sem isso, o Next bloqueia os scripts de dev e a página fica sem interação.
  allowedDevOrigins: ["192.168.*.*"],
  // Comprovante de pagamento vai pela Server Action: até 4 MB de arquivo (a Vercel aceita 4,5 MB por requisição).
  // O navegador reduz a foto antes e recusa o que passar de 4 MB; o bucket confere de novo.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  cacheComponents: true,
  partialPrefetching: true,
  // Geração de xlsx no Route Handler de exportação: usa recursos do Node, fica fora do bundle
  // (o @react-pdf/renderer o Next já deixa de fora sozinho)
  // @resvg/resvg-js: desenha os gráficos como PNG para o xlsx (binário nativo, também fora do bundle)
  serverExternalPackages: ["exceljs", "@resvg/resvg-js"],
  // A fonte dos gráficos do xlsx é lida do disco na hora: precisa ir junto no deploy da rota de exportação
  outputFileTracingIncludes: {
    "/configuracoes/exportar/arquivo": ["./node_modules/geist/dist/fonts/geist-sans/Geist-Regular.ttf", "./node_modules/geist/dist/fonts/geist-sans/Geist-SemiBold.ttf"],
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
