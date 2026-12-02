import { describe, expect, it } from "vitest";
import { agruparOutras, desenharColunas, desenharMedidores, escala, medidores, rotuloEixo, svgTexto } from "@/lib/graficos";

describe("escala do eixo", () => {
  it("usa números redondos", () => {
    expect(escala(16800)).toEqual({ topo: 20000, marcas: [0, 5000, 10000, 15000, 20000] });
    expect(escala(880)).toEqual({ topo: 1000, marcas: [0, 250, 500, 750, 1000] });
  });
  it("sem valores, um eixo vazio que não divide por zero", () => {
    expect(escala(0)).toEqual({ topo: 1, marcas: [0] });
  });
  it("rótulo compacto em pt-BR", () => {
    expect(rotuloEixo(15000)).toBe("15 mil"); // espaço que não quebra a linha
    expect(rotuloEixo(500)).toBe("500");
  });
});

describe("medidores", () => {
  it("com planejado: % do planejado e estouro", () => {
    const [pets, mercado] = medidores([
      { nome: "Pets", valor: 1000, limite: 880 },
      { nome: "Mercado", valor: 400, limite: 800 },
    ]);
    expect(pets).toMatchObject({ pct: 100, estourou: true });
    expect(pets.rotulo).toContain("estourou");
    expect(mercado).toMatchObject({ pct: 50, estourou: false });
  });
  it("sem planejado mas com gasto: barra cheia e o aviso escrito", () => {
    const [m] = medidores([{ nome: "Lazer", valor: 120, limite: 0 }]);
    expect(m.pct).toBe(100);
    expect(m.rotulo).toContain("sem planejamento");
  });
  it("sem limite: relativo ao maior (cartões por pessoa)", () => {
    const [a, b] = medidores([{ nome: "Ana", valor: 300, cor: "#DB2777" }, { nome: "Leo", valor: 150 }]);
    expect([a.pct, b.pct]).toEqual([100, 50]);
    expect(a.cor).toBe("#DB2777");
  });
});

describe("agruparOutras", () => {
  it("o que passa do máximo vira uma linha Outras com a soma", () => {
    const itens = Array.from({ length: 9 }, (_, i) => ({ nome: `C${i}`, valor: 10, limite: 20 }));
    const r = agruparOutras(itens, 7);
    expect(r).toHaveLength(7);
    expect(r[6]).toMatchObject({ nome: "Outras (3)", valor: 30, limite: 60 });
  });
});

describe("desenho vetorial", () => {
  it("colunas: duas barras por mês, mais legenda e eixo", () => {
    const d = desenharColunas("Últimos meses", [{ rotulo: "Nov", renda: 16000, saidas: 9000 }, { rotulo: "Dez", renda: 16800, saidas: 12000 }]);
    const textos = d.elementos.filter((e) => e.t === "texto").map((e) => (e as { texto: string }).texto);
    expect(textos).toEqual(expect.arrayContaining(["Renda", "Saídas", "Nov", "Dez", "20 mil"]));
  });
  it("o SVG escapa o texto e tem fundo branco", () => {
    const svg = svgTexto(desenharMedidores("A & B", medidores([{ nome: "<x>", valor: 1 }])));
    expect(svg).toContain("A &amp; B");
    expect(svg).toContain("&lt;x&gt;");
    expect(svg.startsWith("<svg")).toBe(true);
  });
});
