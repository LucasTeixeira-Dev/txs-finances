import ExcelJS from "exceljs";
import { describe, expect, it, vi } from "vitest";

// Os geradores são "server-only"; no teste rodam direto no Node.
vi.mock("server-only", () => ({}));

const { gerarXlsx } = await import("../src/lib/exportar-xlsx");
const { gerarPdf } = await import("../src/lib/exportar-pdf");
import type { Secao } from "../src/lib/exportacao";
import { desenharColunas, desenharMedidores, medidores } from "../src/lib/graficos";
import { emLotes } from "../src/lib/lotes";

// Dados fictícios (Ana/Leo), no formato que montarExportacao entrega
const secoes: Secao[] = [
  {
    id: "resumo", titulo: "Resumo completo",
    tabelas: [{
      subtitulo: "Resumo de cada mês", chaveTotal: "competencia",
      colunas: [
        { chave: "competencia", rotulo: "Mês", tipo: "mes" },
        { chave: "renda", rotulo: "Renda", tipo: "moeda" },
        { chave: "taxa", rotulo: "Taxa", tipo: "pct" },
        { chave: "reserva", rotulo: "Reserva (meses)", tipo: "decimal" },
      ],
      linhas: [
        { competencia: "2026-11-01", renda: 16000, taxa: 12.5, reserva: 0.4 },
        { competencia: "2026-12-01", renda: 16800, taxa: null, reserva: null },
        { competencia: "TOTAL", renda: 32800, taxa: null, reserva: null },
      ],
    }],
  },
  {
    id: "saidas", titulo: "Saídas",
    tabelas: [{
      colunaCor: "responsavel",
      colunas: [
        { chave: "data", rotulo: "Data", tipo: "data" },
        { chave: "descricao", rotulo: "Descrição", tipo: "texto" },
        { chave: "responsavel", rotulo: "Quem usou", tipo: "texto" },
        { chave: "valor", rotulo: "Valor", tipo: "moeda" },
      ],
      linhas: [
        { data: "2026-12-08", descricao: "Mercado (ação, pão)", responsavel: "Ana", cor: "#DB2777", valor: 100 },
        { data: "2026-12-09", descricao: "Estorno", responsavel: "Leo", cor: "#2563EB", valor: -50 },
      ],
    }],
  },
  { id: "livre", titulo: "Dinheiro livre", tabelas: [{ colunas: [{ chave: "valor", rotulo: "Valor", tipo: "moeda" }], linhas: [] }] },
];

describe("emLotes", () => {
  it("roda no máximo N por vez e mantém a ordem", async () => {
    let ativos = 0, pico = 0;
    const r = await emLotes([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 4, async (x) => {
      ativos++; pico = Math.max(pico, ativos);
      await new Promise((ok) => setTimeout(ok, 11 - x));
      ativos--;
      return x * 10;
    });
    expect(r).toEqual([10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
    expect(pico).toBe(4);
  });
});

describe("exportação xlsx", () => {
  it("cria uma aba por filtro, com valores numéricos e o total", async () => {
    const buffer = await gerarXlsx(secoes, "Nov 2026 a Dez 2026", "01/12/2026 10:00");
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Resumo completo", "Saídas", "Dinheiro livre"]);

    const resumo = wb.getWorksheet("Resumo completo")!;
    expect(resumo.getCell("A1").value).toBe("TxS Finances · Resumo completo");
    expect(resumo.getCell("A2").value).toBe("Período: Nov 2026 a Dez 2026");
    // linha 5 = subtítulo, 6 = cabeçalho, 7 = nov/26
    expect(resumo.getCell("B7").value).toBe(16000);
    // reserva em meses não pode virar inteiro (0,4 aparecia como 0)
    expect(resumo.getCell("D7").value).toBe(0.4);
    expect(resumo.getCell("D7").numFmt).toBe("0.0");
    expect(resumo.getCell("B7").numFmt).toContain("R$");
    expect(resumo.getCell("C7").value).toBeCloseTo(0.125); // 12,5% como número
    expect(resumo.getCell("A7").value).toBeInstanceOf(Date);
    expect(resumo.getCell("A9").value).toBe("TOTAL");
    expect(resumo.getCell("B9").value).toBe(32800);
    expect(resumo.getRow(9).font?.bold).toBe(true);
  });

  it("pinta o nome de quem usou com a cor fixa e mantém estorno negativo", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await gerarXlsx(secoes, "Dez 2026", "agora")) as unknown as ArrayBuffer);
    const saidas = wb.getWorksheet("Saídas")!;
    expect(saidas.getCell("C6").value).toBe("Ana");
    expect(saidas.getCell("C6").font?.color?.argb).toBe("FFDB2777");
    expect(saidas.getCell("D7").value).toBe(-50);
    expect(saidas.getCell("B6").value).toBe("Mercado (ação, pão)");
  });

  it("avisa quando não há nada no período", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await gerarXlsx(secoes, "Dez 2026", "agora")) as unknown as ArrayBuffer);
    expect(wb.getWorksheet("Dinheiro livre")!.getCell("A6").value).toBe("Nada no período.");
  });
});

describe("exportação pdf", () => {
  it("gera um PDF válido com as seções", async () => {
    const buffer = await gerarPdf(secoes, "Nov 2026 a Dez 2026", "01/12/2026 10:00");
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
    expect(buffer.byteLength).toBeGreaterThan(2000);
  }, 20000);
});

describe("exportação com gráficos", () => {
  const graficos: Secao = {
    id: "graficos", titulo: "Gráficos",
    graficos: [
      desenharColunas("Renda × saídas por mês", [{ rotulo: "Nov/26", renda: 16000, saidas: 9000 }, { rotulo: "Dez/26", renda: 16800, saidas: 12000 }]),
      desenharMedidores("Despesas por categoria", medidores([{ nome: "Mercado", valor: 400, limite: 800 }, { nome: "Pets", valor: 1000, limite: 880 }])),
    ],
    tabelas: [{ colunas: [{ chave: "mes", rotulo: "Mês", tipo: "texto" }], linhas: [{ mes: "Nov/26" }] }],
  };

  it("xlsx: os gráficos entram como imagens na aba, antes da tabela", async () => {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load((await gerarXlsx([graficos], "Nov 2026 a Dez 2026", "agora")) as unknown as ArrayBuffer);
    const aba = wb.getWorksheet("Gráficos")!;
    const imagens = aba.getImages();
    expect(imagens).toHaveLength(2);
    const png = wb.getImage(Number(imagens[0].imageId));
    expect(png.extension).toBe("png");
    expect(imagens[1].range.tl.nativeRow).toBeGreaterThan(imagens[0].range.tl.nativeRow);
  }, 20000);

  it("pdf: desenha os gráficos sem erro", async () => {
    const buffer = await gerarPdf([graficos], "Dez 2026", "agora");
    expect(buffer.subarray(0, 5).toString()).toBe("%PDF-");
  }, 20000);
});
