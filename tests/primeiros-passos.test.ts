import { describe, expect, it } from "vitest";
import { passoDe, passoFeito, PASSOS, progresso, type Contagens } from "@/lib/primeiros-passos";

const vazio: Contagens = { membros: 1, contas: 0, cartoes: 0, categorias: 0, contasFixas: 0, entradas: 0, dividas: 0, metas: 0 };
const completo: Contagens = { membros: 2, contas: 3, cartoes: 1, categorias: 10, contasFixas: 4, entradas: 2, dividas: 1, metas: 1 };

describe("primeiros passos (RF05)", () => {
  it("8 passos, na ordem do requisito", () => {
    expect(PASSOS.map((p) => p.chave)).toEqual(["membros", "contas", "cartoes", "categorias", "contasFixas", "entradas", "dividas", "metas"]);
  });

  it("membros só conta com a segunda pessoa; os outros, com um cadastro", () => {
    expect(passoFeito("membros", vazio)).toBe(false);
    expect(passoFeito("membros", { ...vazio, membros: 2 })).toBe(true);
    expect(passoFeito("contas", { ...vazio, contas: 1 })).toBe(true);
  });

  it("progresso: quantos feitos e o primeiro pendente", () => {
    expect(progresso(vazio)).toEqual({ feitos: 0, total: 8, proximo: 1 });
    expect(progresso({ ...vazio, membros: 2, contas: 1, categorias: 5 })).toEqual({ feitos: 3, total: 8, proximo: 3 });
    expect(progresso(completo)).toEqual({ feitos: 8, total: 8, proximo: null });
  });

  it("passoDe: usa o ?passo válido; senão, o primeiro pendente", () => {
    expect(passoDe("4", vazio)).toBe(4);
    expect(passoDe(["8"], vazio)).toBe(8);
    expect(passoDe("0", { ...vazio, membros: 2 })).toBe(2);
    expect(passoDe("9", vazio)).toBe(1);
    expect(passoDe("abc", vazio)).toBe(1);
    expect(passoDe(undefined, completo)).toBe(1);
  });
});
