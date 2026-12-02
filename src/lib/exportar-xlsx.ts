import "server-only";
import ExcelJS from "exceljs";
import type { Coluna, Secao, Tabela } from "@/lib/exportacao";
import { desenhoParaPng } from "@/lib/grafico-png";

/** Altura padrão de uma linha do Excel, em px (15 pt): usada para pular as linhas que a imagem ocupa. */
const PX_POR_LINHA = 20;

/** RF25 · xlsx: cada filtro vira uma aba, com valores numéricos (não texto). */

const FORMATO: Record<Coluna["tipo"], string | undefined> = {
  moeda: '"R$" #,##0.00;[Red]-"R$" #,##0.00',
  pct: "0.0%",
  data: "dd/mm/yyyy",
  mes: "mm/yyyy",
  inteiro: "0",
  decimal: "0.0",
  texto: undefined,
};

function dataUTC(iso: string): Date {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d));
}

function valorCelula(col: Coluna, valor: string | number | null): ExcelJS.CellValue {
  if (valor === null || valor === undefined) return null;
  switch (col.tipo) {
    case "moeda":
    case "inteiro":
    case "decimal":
      return Number(valor);
    case "pct":
      return Number(valor) / 100; // o banco entrega 12.3 → 12,3%
    case "data":
    case "mes":
      return /^\d{4}-\d{2}-\d{2}/.test(String(valor)) ? dataUTC(String(valor)) : String(valor); // "TOTAL" fica texto
    default:
      return String(valor);
  }
}

function escreverTabela(aba: ExcelJS.Worksheet, t: Tabela) {
  if (t.subtitulo) {
    const r = aba.addRow([t.subtitulo]);
    r.font = { bold: true, size: 12 };
  }
  const cabecalho = aba.addRow(t.colunas.map((c) => c.rotulo));
  cabecalho.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cabecalho.eachCell((cel) => { cel.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF047857" } }; });

  if (t.linhas.length === 0) {
    aba.addRow(["Nada no período."]).font = { italic: true, color: { argb: "FF71717A" } };
  }
  for (const linha of t.linhas) {
    const r = aba.addRow(t.colunas.map((c) => valorCelula(c, linha[c.chave])));
    t.colunas.forEach((c, i) => {
      const cel = r.getCell(i + 1);
      const fmt = FORMATO[c.tipo];
      if (fmt) cel.numFmt = fmt;
      // Nome de quem usou o cartão, na cor fixa da pessoa
      if (t.colunaCor === c.chave && typeof linha.cor === "string" && /^#[0-9a-f]{6}$/i.test(linha.cor)) {
        cel.font = { color: { argb: `FF${linha.cor.slice(1).toUpperCase()}` }, bold: true };
      }
    });
    if (t.chaveTotal && linha[t.chaveTotal] === "TOTAL") r.font = { bold: true };
  }
  aba.addRow([]);
}

export async function gerarXlsx(secoes: Secao[], periodo: string, geradoEm: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "TxS Finances";
  wb.created = new Date();

  for (const secao of secoes) {
    const aba = wb.addWorksheet(secao.titulo.slice(0, 31));
    aba.addRow([`TxS Finances · ${secao.titulo}`]).font = { bold: true, size: 14 };
    aba.addRow([`Período: ${periodo}`]);
    aba.addRow([`Gerado em ${geradoEm}`]).font = { color: { argb: "FF71717A" } };
    aba.addRow([]);
    // Gráficos (aba Gráficos): imagem PNG ancorada na linha atual; as linhas que ela cobre ficam vazias
    for (const d of secao.graficos ?? []) {
      const { png, largura, altura } = desenhoParaPng(d);
      const imagem = wb.addImage({ buffer: png as unknown as ExcelJS.Buffer, extension: "png" });
      aba.addImage(imagem, { tl: { col: 0, row: aba.rowCount }, ext: { width: largura, height: altura } });
      for (let i = 0; i < Math.ceil(altura / PX_POR_LINHA) + 1; i++) aba.addRow([]);
    }
    secao.tabelas.forEach((t) => escreverTabela(aba, t));

    // Largura das colunas: a maior pedida pelas tabelas da aba
    const larguras: number[] = [];
    secao.tabelas.forEach((t) => t.colunas.forEach((c, i) => { larguras[i] = Math.max(larguras[i] ?? 10, c.largura ?? 15); }));
    larguras.forEach((l, i) => { aba.getColumn(i + 1).width = l; });
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}
