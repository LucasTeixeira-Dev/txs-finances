import { NextResponse, type NextRequest } from "next/server";
import { getCasa } from "@/lib/dados";
import { FILTROS, MAX_MESES, mesesDoPeriodo, montarExportacao, type Filtro } from "@/lib/exportacao";
import { gerarPdf } from "@/lib/exportar-pdf";
import { gerarXlsx } from "@/lib/exportar-xlsx";
import { FUSO, mesDeCampo, mesParam, nomeMes } from "@/lib/format";

/**
 * GET /configuracoes/exportar/arquivo?de=AAAA-MM&ate=AAAA-MM&formato=xlsx|pdf&f=resumo&f=saidas…
 * Gera o arquivo na hora, com a sessão do usuário (RLS ativo), e entrega direto: nada fica guardado no servidor.
 */
export async function GET(request: NextRequest) {
  const casa = await getCasa(); // sessão validada aqui dentro (sem login → /login)
  const params = request.nextUrl.searchParams;
  const voltar = (erro: string) => {
    const url = new URL("/configuracoes/exportar", request.url);
    params.forEach((v, k) => url.searchParams.append(k, v));
    url.searchParams.set("erro", erro);
    return NextResponse.redirect(url, 303);
  };

  const de = mesDeCampo(params.get("de"));
  const ate = mesDeCampo(params.get("ate"));
  const formato = params.get("formato");
  const validos = new Set<string>(FILTROS.map((f) => f.id));
  const filtros = params.getAll("f").filter((f): f is Filtro => validos.has(f));

  if (!de || !ate) return voltar("Escolha o mês inicial e o mês final.");
  if (de > ate) return voltar("O mês inicial precisa ser antes do mês final.");
  if (mesesDoPeriodo(de, ate).at(-1) !== ate) return voltar(`O período pode ter no máximo ${MAX_MESES} meses.`);
  if (formato !== "xlsx" && formato !== "pdf") return voltar("Escolha o formato: xlsx ou pdf.");
  if (filtros.length === 0) return voltar("Marque pelo menos um item para exportar.");

  const periodo = de === ate ? nomeMes(de) : `${nomeMes(de)} a ${nomeMes(ate)}`;
  const geradoEm = new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, dateStyle: "short", timeStyle: "short" }).format(new Date());
  const nome = `txs-finances_${mesParam(de)}${de === ate ? "" : `_a_${mesParam(ate)}`}.${formato}`;

  let arquivo: Buffer;
  try {
    const secoes = await montarExportacao(casa.id, de, ate, filtros);
    arquivo = formato === "xlsx" ? await gerarXlsx(secoes, periodo, geradoEm) : await gerarPdf(secoes, periodo, geradoEm);
  } catch (e) {
    console.error("exportar:", e);
    return voltar("Não foi possível gerar o arquivo agora. Tente de novo ou escolha um período menor.");
  }
  return new Response(new Uint8Array(arquivo), {
    headers: {
      "Content-Type": formato === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/pdf",
      "Content-Disposition": `attachment; filename="${nome}"`,
      "Cache-Control": "no-store",
    },
  });
}
