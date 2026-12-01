import { describe, expect, it } from "vitest";
import { validarSenha } from "../src/lib/senha";

describe("regra de senha", () => {
  it("aceita senha com todos os critérios", () => {
    expect(validarSenha("Casa@2026")).toBeNull();
    expect(validarSenha(String.raw`a1B\cdefg`)).toBeNull(); // barra invertida conta como especial
    expect(validarSenha("a1Bcdef`")).toBeNull(); // crase também
  });
  it("aponta o que falta", () => {
    expect(validarSenha("Ab1@")).toContain("8 caracteres");
    expect(validarSenha("casa@2026")).toContain("maiúscula");
    expect(validarSenha("CASA@2026")).toContain("minúscula");
    expect(validarSenha("Casa@casa")).toContain("número");
    expect(validarSenha("Casa20266")).toContain("caractere especial");
  });
  it("letra acentuada não conta como caractere especial (igual ao Supabase)", () => {
    expect(validarSenha("Casaé2026")).toContain("caractere especial");
  });
  it("lista todas as regras que faltam", () => {
    expect(validarSenha("")).toBe(
      "A senha precisa ter: 8 caracteres ou mais, uma letra maiúscula, uma letra minúscula, um número, um caractere especial (! @ # $ % & * …).",
    );
  });
  it("limite de tamanho", () => {
    expect(validarSenha("Aa1@" + "x".repeat(70))).toContain("no máximo 72");
  });
});
