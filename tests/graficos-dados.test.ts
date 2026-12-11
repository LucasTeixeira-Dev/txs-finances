import { describe, expect, it } from "vitest";
import type { ResumoMes } from "@/lib/dados";
import { colunasAPagar, colunasLancamentos, colunasResumo, totaisAPagar, ultimosMeses, type ValoresConta } from "@/lib/graficos-dados";

describe("últimos meses", () => {
  it("6 competências terminando no mês, da mais antiga para a mais nova, virando o ano", () => {
    expect(ultimosMeses("2027-02-01")).toEqual([
      "2026-09-01", "2026-10-01", "2026-11-01", "2026-12-01", "2027-01-01", "2027-02-01",
    ]);
  });
  it("aceita outro tamanho", () => {
    expect(ultimosMeses("2026-12-01", 2)).toEqual(["2026-11-01", "2026-12-01"]);
  });
});

describe("colunas do resumo do mês", () => {
  it("tira as duas séries de cada mês; mês sem resumo vale zero", () => {
    const resumo = { dividas_planejadas: "500.00", dividas_pagas: "380" } as unknown as ResumoMes;
    const colunas = colunasResumo(["2026-11-01", "2026-12-01"], [null, resumo], (r) => [r.dividas_planejadas, r.dividas_pagas]);
    expect(colunas).toEqual([
      { rotulo: "Nov/26", a: 0, b: 0 },
      { rotulo: "Dez/26", a: 500, b: 380 },
    ]);
  });
});

describe("totais de A pagar", () => {
  const conta = (situacao: ValoresConta["situacao"], referencia: number | null, realizado: number | null): ValoresConta =>
    ({ situacao, valor_referencia: referencia, valor_realizado: realizado });

  it("previsto pela referência, pago pelo pago e falta só das abertas", () => {
    expect(totaisAPagar([
      conta("paga", 100, 105),      // aluguel pago com diferença
      conta("pendente", 200, null), // luz ainda aberta
      conta("atrasada", 50, null),  // internet vencida
    ])).toEqual({ previsto: 350, pago: 105, falta: 250 });
  });
  it("não cobrada fica fora de tudo", () => {
    expect(totaisAPagar([conta("nao_cobrada", 80, null), conta("pendente", 20, null)]))
      .toEqual({ previsto: 20, pago: 0, falta: 20 });
  });
  it("paga sem valor de referência entra no previsto pelo que foi pago", () => {
    expect(totaisAPagar([conta("paga", null, 60)])).toEqual({ previsto: 60, pago: 60, falta: 0 });
  });
  it("variável aberta sem planejado nem último valor não soma na falta", () => {
    expect(totaisAPagar([conta("pendente", null, null)])).toEqual({ previsto: 0, pago: 0, falta: 0 });
  });
  it("um mês por coluna", () => {
    expect(colunasAPagar(["2026-11-01", "2026-12-01"], [[conta("paga", 100, 100)], []])).toEqual([
      { rotulo: "Nov/26", a: 100, b: 100 },
      { rotulo: "Dez/26", a: 0, b: 0 },
    ]);
  });
});

describe("colunas de Lançamentos", () => {
  it("receitas × despesas por mês; os outros tipos ficam fora", () => {
    const colunas = colunasLancamentos(["2026-11-01", "2026-12-01"], [
      { competencia: "2026-11-01", tipo: "receita", valor: "1000" },
      { competencia: "2026-11-01", tipo: "despesa", valor: 300 },
      { competencia: "2026-12-01", tipo: "despesa", valor: "50.5" },
      { competencia: "2026-12-01", tipo: "pagamento_divida", valor: 999 },
    ]);
    expect(colunas).toEqual([
      { rotulo: "Nov/26", a: 1000, b: 300 },
      { rotulo: "Dez/26", a: 0, b: 50.5 },
    ]);
  });
});
