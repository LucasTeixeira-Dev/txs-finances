import { describe, expect, it } from "vitest";
import { brl } from "@/lib/format";
import { descreverRegistro, intervaloDoMes, quando, type NomesHistorico, type RegistroAuditoria } from "@/lib/historico";

const ANA = "22222222-2222-2222-2222-222222222222";
const nomes: NomesHistorico = {
  pessoas: new Map([[ANA, "Ana"]]),
  contas: new Map([["c1", "Conta conjunta"]]),
  categorias: new Map([["k1", "Mercado"], ["k2", "Pets"]]),
  cartoes: new Map([["n1", "Nubank"]]),
  dividas: new Map(),
  metas: new Map(),
};

function registro(r: Partial<RegistroAuditoria>): RegistroAuditoria {
  return { id: 1, tabela: "lancamentos", registro_id: "l1", acao: "UPDATE", usuario_id: ANA, em: "2026-12-02T17:32:00Z", antes: null, depois: null, ...r };
}

const lancamento = {
  id: "l1", casa_id: "casa", tipo: "despesa", status: "efetivado", descricao: "Mercado do mês", valor: 100,
  data: "2026-12-02", competencia: "2026-12-01", conta_origem_id: "c1", conta_destino_id: null, categoria_id: "k1",
  atualizado_em: "2026-12-02T17:00:00Z",
};

describe("descreverRegistro (RF26)", () => {
  it("alteração: frase com o nome e só os campos que mudaram, com valor e ids legíveis", () => {
    const item = descreverRegistro(registro({
      antes: lancamento,
      depois: { ...lancamento, valor: 120, categoria_id: "k2", atualizado_em: "2026-12-02T17:32:00Z" },
    }), nomes);
    expect(item?.quem).toBe("Ana");
    expect(item?.frase).toBe("alterou o lançamento “Mercado do mês”");
    expect(item?.detalhes).toEqual([`valor: ${brl(100)} → ${brl(120)}`, "categoria: Mercado → Pets"]);
  });

  it("cancelar e reativar viram o verbo da frase (sem repetir a situação nos detalhes)", () => {
    const cancelou = descreverRegistro(registro({ antes: lancamento, depois: { ...lancamento, status: "cancelado" } }), nomes);
    expect(cancelou?.frase).toBe("cancelou o lançamento “Mercado do mês”");
    expect(cancelou?.detalhes).toEqual([]);
    const reativou = descreverRegistro(registro({ antes: { ...lancamento, status: "cancelado" }, depois: lancamento }), nomes);
    expect(reativou?.frase.startsWith("reativou")).toBe(true);
  });

  it("inclusão: resumo com tipo, valor, data, mês, categoria e conta", () => {
    const item = descreverRegistro(registro({ acao: "INSERT", depois: lancamento }), nomes);
    expect(item?.frase).toBe("registrou o lançamento “Mercado do mês”");
    expect(item?.detalhes).toEqual([
      "tipo: Despesa", `valor: ${brl(100)}`, "data: 02/12/2026", "mês: Dez 2026", "categoria: Mercado", "saiu de: Conta conjunta",
    ]);
  });

  it("exclusão usa o 'antes'; id que não existe mais vira (excluído)", () => {
    const item = descreverRegistro(registro({ acao: "DELETE", antes: { ...lancamento, categoria_id: "sumiu" } }), nomes);
    expect(item?.frase).toBe("excluiu o lançamento “Mercado do mês”");
    expect(item?.detalhes).toContain("categoria: (excluído)");
  });

  it("esconde o que o sistema faz sozinho e alteração sem campo visível", () => {
    expect(descreverRegistro(registro({ tabela: "faturas", acao: "INSERT", depois: { cartao_id: "n1", competencia: "2026-12-01" } }), nomes)).toBeNull();
    expect(descreverRegistro(registro({ antes: lancamento, depois: { ...lancamento, atualizado_em: "2026-12-03T10:00:00Z" } }), nomes)).toBeNull();
  });

  it("fatura (valor do banco), conta fixa x entrada mensal, previsto e membro", () => {
    const fatura = { id: "f1", cartao_id: "n1", competencia: "2026-12-01", valor_informado: null };
    const f = descreverRegistro(registro({ tabela: "faturas", antes: fatura, depois: { ...fatura, valor_informado: 1234.5 } }), nomes);
    expect(f?.frase).toBe("alterou a fatura “Nubank · Dez 2026”");
    expect(f?.detalhes).toEqual([`valor do banco: — → ${brl(1234.5)}`]);

    const conta = descreverRegistro(registro({ tabela: "recorrencias", acao: "INSERT", depois: { descricao: "Aluguel", tipo: "despesa", natureza: "fixa" } }), nomes);
    expect(conta?.frase).toBe("criou a conta fixa “Aluguel”");
    expect(conta?.detalhes).toContain("tipo: Despesa"); // mesma grafia dos lançamentos
    const entrada = descreverRegistro(registro({ tabela: "recorrencias", acao: "INSERT", depois: { descricao: "Salário", tipo: "receita", natureza: "fixa" } }), nomes);
    expect(entrada?.frase).toBe("criou a entrada mensal “Salário”");

    const previsto = descreverRegistro(registro({ tabela: "previstos", acao: "INSERT", depois: { categoria_id: "k2", valor: 500, inicio_mes: "2026-12-01" } }), nomes);
    expect(previsto?.frase).toBe("criou o previsto de “Pets”");
    expect(previsto?.detalhes).toEqual([`valor: ${brl(500)}`, "a partir de: Dez 2026"]);

    const membro = descreverRegistro(registro({ tabela: "membros", acao: "INSERT", depois: { usuario_id: ANA, papel: "membro", cor: "#DB2777" } }), nomes);
    expect(membro?.frase).toBe("criou o membro “Ana”");
  });

  it("quem: ex-membro e sistema", () => {
    expect(descreverRegistro(registro({ usuario_id: "outro", acao: "INSERT", depois: lancamento }), nomes)?.quem).toBe("Ex-membro");
    expect(descreverRegistro(registro({ usuario_id: null, acao: "INSERT", depois: lancamento }), nomes)?.quem).toBe("Sistema");
  });
});

describe("datas do histórico", () => {
  it("quando: horário de São Paulo", () => {
    expect(quando("2026-12-02T17:32:00Z")).toBe("02/12, 14:32");
    expect(quando("2026-12-01T02:00:00Z")).toBe("30/11, 23:00"); // ainda é novembro em São Paulo
  });
  it("intervaloDoMes: meia-noite de São Paulo", () => {
    expect(intervaloDoMes("2026-12-01", "2027-01-01")).toEqual({ de: "2026-12-01T00:00:00-03:00", ate: "2027-01-01T00:00:00-03:00" });
  });
});
