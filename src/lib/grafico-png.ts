import "server-only";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { svgTexto, type Desenho } from "@/lib/graficos";

/**
 * Desenho → PNG (para o xlsx, que não aceita SVG). A fonte vai junto no arquivo (Geist), sem depender
 * das fontes do servidor; next.config inclui os .ttf no deploy da rota de exportação.
 */
const FONTES = ["Geist-Regular.ttf", "Geist-SemiBold.ttf"].map((f) =>
  path.join(process.cwd(), "node_modules", "geist", "dist", "fonts", "geist-sans", f));

/** Escala 2× para ficar nítido no zoom do Excel; devolve também o tamanho de exibição (px). */
export function desenhoParaPng(d: Desenho): { png: Buffer; largura: number; altura: number } {
  const resvg = new Resvg(svgTexto(d, "Geist"), {
    fitTo: { mode: "zoom", value: 2 },
    font: { fontFiles: FONTES, loadSystemFonts: false, defaultFontFamily: "Geist" },
  });
  return { png: resvg.render().asPng(), largura: d.largura + 16, altura: d.altura + 8 };
}
