import { describe, expect, it } from "vitest";
import { ABAS, comMes, telaComMes } from "@/app/(app)/menu";

describe("menu", () => {
  it("tem os 8 itens na ordem combinada", () => {
    expect(ABAS.map((a) => a.rotulo)).toEqual([
      "Início", "Lançamentos", "Contas do mês", "Cartões", "Planejamento", "Dívidas", "Metas", "Configurações",
    ]);
  });

  it("o mês vai junto só para telas que mostram um mês (e as sub-abas delas)", () => {
    expect(comMes("/painel", "2027-01")).toBe("/painel?mes=2027-01");
    expect(comMes("/contas/pagar", "2027-01")).toBe("/contas/pagar?mes=2027-01");
    expect(comMes("/planejamento/caixinhas", "2027-01")).toBe("/planejamento/caixinhas?mes=2027-01");
    expect(comMes("/dividas", "2027-01")).toBe("/dividas");
    expect(comMes("/configuracoes", "2027-01")).toBe("/configuracoes");
    expect(comMes("/painel", null)).toBe("/painel");
  });

  it("não confunde telas com nome parecido", () => {
    expect(telaComMes("/contas")).toBe(true);
    expect(telaComMes("/contasx")).toBe(false);
    expect(telaComMes("/configuracoes/contas")).toBe(false);
  });
});
