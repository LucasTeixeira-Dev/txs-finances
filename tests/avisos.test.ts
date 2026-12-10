import { describe, expect, it } from "vitest";
import {
  diaNoMes, diasAte, fraseAviso, itensContas, itensDividas, itensFaturas, montarAvisos, quandoVence, type ItemVencimento,
} from "@/lib/avisos";

const HOJE = "2026-12-28";
const item = (nome: string, vencimento: string, tipo: ItemVencimento["tipo"] = "conta"): ItemVencimento =>
  ({ tipo, id: nome, nome, vencimento, valor: 100, href: "/contas" });

describe("avisos de vencimento: frases", () => {
  it("hoje, amanhã, daqui N dias, ontem, há N dias", () => {
    expect(quandoVence(0)).toBe("vence hoje");
    expect(quandoVence(1)).toBe("vence amanhã");
    expect(quandoVence(5)).toBe("vence daqui 5 dias");
    expect(quandoVence(-1)).toBe("venceu ontem");
    expect(quandoVence(-3)).toBe("venceu há 3 dias");
  });

  it("conta, fatura e dívida", () => {
    expect(fraseAviso({ tipo: "conta", nome: "Aluguel", dias: 5 })).toBe("Sua conta Aluguel vence daqui 5 dias");
    expect(fraseAviso({ tipo: "fatura", nome: "Nubank", dias: 1 })).toBe("Sua fatura Nubank vence amanhã");
    expect(fraseAviso({ tipo: "divida", nome: "Banco X", dias: 0 })).toBe("Sua dívida Banco X vence hoje");
  });

  it("conta os dias pela data, inclusive na virada do ano", () => {
    expect(diasAte(HOJE, "2027-01-02")).toBe(5);
    expect(diasAte(HOJE, "2026-12-27")).toBe(-1);
  });
});

describe("avisos de vencimento: o que entra", () => {
  it("de 30 dias atrás até daqui 5, o mais atrasado primeiro", () => {
    const avisos = montarAvisos([
      item("Internet", "2027-01-03"),   // 6 dias: fora
      item("Aluguel", "2027-01-02"),    // 5 dias: entra (virada do mês e do ano)
      item("Luz", HOJE),
      item("Nubank", "2026-12-29", "fatura"),
      item("Água", "2026-11-28"),       // há 30 dias: entra
      item("Gás", "2026-11-27"),        // há 31 dias: fora
    ], HOJE);
    expect(avisos.map((a) => [a.nome, a.dias])).toEqual([["Água", -30], ["Luz", 0], ["Nubank", 1], ["Aluguel", 5]]);
  });

  it("não repete o mesmo vencimento", () => {
    expect(montarAvisos([item("Luz", HOJE), item("Luz", HOJE)], HOJE)).toHaveLength(1);
  });

  it("contas: só despesas pendentes ou atrasadas; a variável usa o planejado (ou o último valor); a avulsa, o dela", () => {
    const base = { natureza: "fixa" as const, valor_previsto: "2000", ultimo_valor: null, vencimento: "2027-01-02" };
    const itens = itensContas([
      { ...base, recorrencia_id: "a", descricao: "Aluguel", tipo: "despesa", situacao: "pendente" },
      { ...base, recorrencia_id: "b", descricao: "Paga", tipo: "despesa", situacao: "paga" },
      { ...base, recorrencia_id: "c", descricao: "Salário", tipo: "receita", situacao: "pendente" },
      { ...base, recorrencia_id: "d", descricao: "Luz", tipo: "despesa", situacao: "atrasada", natureza: "variavel", valor_previsto: "150", ultimo_valor: "180" },
      { ...base, recorrencia_id: "f", descricao: "Água", tipo: "despesa", situacao: "pendente", natureza: "variavel", valor_previsto: null, ultimo_valor: "90" },
      { ...base, recorrencia_id: "e", descricao: "IPVA", tipo: "despesa", situacao: "pendente", natureza: "avulsa", valor_previsto: "1200" },
    ]);
    expect(itens.map((i) => [i.nome, i.valor, i.estimado, i.href])).toEqual([
      ["Aluguel", 2000, undefined, "/contas/pagar?mes=2027-01"],
      ["Luz", 150, "planejado", "/contas/pagar?mes=2027-01"],
      ["Água", 90, "último valor", "/contas/pagar?mes=2027-01"],
      ["IPVA", 1200, undefined, "/contas/pagar?mes=2027-01"],
    ]);
  });

  it("faturas: só com valor em aberto", () => {
    const itens = itensFaturas([
      { id: "f1", cartao: "Nubank", competencia: "2027-01-01", data_vencimento: "2027-01-02", falta_pagar: "1250.5" },
      { id: "f2", cartao: "Inter", competencia: "2027-01-01", data_vencimento: "2027-01-02", falta_pagar: "0" },
    ]);
    expect(itens.map((i) => [i.nome, i.valor, i.href])).toEqual([["Nubank", 1250.5, "/cartoes?mes=2027-01"]]);
  });

  it("dívidas: um vencimento por mês sem pagamento; nada antes do início nem se quitada", () => {
    const meses = ["2026-11-01", "2026-12-01", "2027-01-01"];
    const itens = itensDividas([
      { id: "d1", credor: "Banco X", dia_vencimento: 31, data_inicio: "2026-11-10", parcela_combinada: "500", quitada: false },
      { id: "d2", credor: "Quitada", dia_vencimento: 10, data_inicio: "2026-01-01", parcela_combinada: "100", quitada: true },
      { id: "d3", credor: "Sem dia", dia_vencimento: null, data_inicio: "2026-01-01", parcela_combinada: "100", quitada: false },
    ], [{ divida_id: "d1", competencia: "2026-12-01" }], meses);
    // nov: 30/11 (31 → último dia); dez: pago; jan: 31/01
    expect(itens.map((i) => i.vencimento)).toEqual(["2026-11-30", "2027-01-31"]);
  });

  it("dia 31 em fevereiro vira o último dia", () => {
    expect(diaNoMes("2027-02-01", 31)).toBe("2027-02-28");
    expect(diaNoMes("2028-02-01", 31)).toBe("2028-02-29");
  });
});
