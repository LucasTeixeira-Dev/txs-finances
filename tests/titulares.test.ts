import { describe, expect, it } from "vitest";
import { agruparPorTitular } from "@/lib/cadastros";

const LEO = "11111111-1111-1111-1111-111111111111";
const ANA = "22222222-2222-2222-2222-222222222222";
const membros = [
  { usuario_id: LEO, nome: "Leo", cor: "#2563EB" },
  { usuario_id: ANA, nome: "Ana", cor: "#DB2777" },
];
const contas = [
  { id: "c1", nome: "Banco do Brasil", titular_id: LEO },
  { id: "c2", nome: "Banco do Brasil", titular_id: ANA },
  { id: "c3", nome: "Carteira", titular_id: null },
  { id: "c4", nome: "Nubank", titular_id: ANA },
];

describe("agruparPorTitular", () => {
  it("quem está usando vem primeiro, depois os outros membros e por último os sem titular", () => {
    const grupos = agruparPorTitular(contas, membros, ANA);
    expect(grupos.map((g) => g.titulo)).toEqual(["Ana (você)", "Leo", "Da carteira (sem titular)"]);
    expect(grupos.map((g) => g.itens.map((c) => c.id))).toEqual([["c2", "c4"], ["c1"], ["c3"]]);
    expect(grupos[0].cor).toBe("#DB2777");
    expect(grupos[2].cor).toBeNull();
  });

  it("não mostra grupo vazio", () => {
    const grupos = agruparPorTitular(contas.filter((c) => c.titular_id !== ANA), membros, ANA);
    expect(grupos.map((g) => g.chave)).toEqual([LEO, "sem-titular"]);
  });

  it("titular desconhecido não some: vai para o último grupo", () => {
    const grupos = agruparPorTitular([{ id: "x", titular_id: "33333333-3333-3333-3333-333333333333" }], membros, LEO);
    expect(grupos).toHaveLength(1);
    expect(grupos[0].chave).toBe("sem-titular");
  });

  it("lista vazia não gera grupo", () => {
    expect(agruparPorTitular([], membros, LEO)).toEqual([]);
  });
});
