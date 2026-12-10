import { describe, expect, it } from "vitest";
import {
  assinaturaConfere, caminhoComprovante, dimensoesReduzidas, MAX_COMPROVANTE, problemaComprovante,
} from "../src/lib/comprovantes-regras";

const CASA = "11111111-1111-1111-1111-111111111111";
const bytes = (...b: number[]) => new Uint8Array([...b, ...Array(12).fill(0)].slice(0, 12));

describe("comprovantes", () => {
  it("reduz a foto para 1600 px no lado maior, sem aumentar foto pequena", () => {
    expect(dimensoesReduzidas(4000, 3000)).toEqual({ largura: 1600, altura: 1200 }); // paisagem
    expect(dimensoesReduzidas(3024, 4032)).toEqual({ largura: 1200, altura: 1600 }); // retrato do celular
    expect(dimensoesReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 });
  });

  it("aceita foto e PDF até 4 MB", () => {
    expect(problemaComprovante("image/jpeg", 300_000)).toBeNull();
    expect(problemaComprovante("application/pdf", MAX_COMPROVANTE)).toBeNull();
    expect(problemaComprovante("application/pdf", MAX_COMPROVANTE + 1)).toMatch(/PDF maior que 4 MB/);
    expect(problemaComprovante("image/png", MAX_COMPROVANTE + 1)).toMatch(/maior que 4 MB/);
    expect(problemaComprovante("text/html", 10)).toMatch(/foto .* ou um PDF/);
    expect(problemaComprovante("image/heic", 10)).toMatch(/foto .* ou um PDF/);
    expect(problemaComprovante("image/jpeg", 0)).toMatch(/vazio/);
  });

  it("confere os primeiros bytes do arquivo", () => {
    expect(assinaturaConfere("image/jpeg", bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(true);
    expect(assinaturaConfere("image/png", bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe(true);
    expect(assinaturaConfere("image/webp", bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50))).toBe(true);
    expect(assinaturaConfere("application/pdf", bytes(0x25, 0x50, 0x44, 0x46, 0x2d))).toBe(true);
    // uma página HTML dizendo que é JPEG ou PDF
    const html = bytes(0x3c, 0x68, 0x74, 0x6d, 0x6c);
    expect(assinaturaConfere("image/jpeg", html)).toBe(false);
    expect(assinaturaConfere("application/pdf", html)).toBe(false);
  });

  it("caminho sempre direto na pasta da casa", () => {
    expect(caminhoComprovante(CASA, "22222222-2222-2222-2222-222222222222", "application/pdf"))
      .toBe(`${CASA}/22222222-2222-2222-2222-222222222222.pdf`);
    expect(caminhoComprovante(CASA, "33333333-3333-3333-3333-333333333333", "image/jpeg")).toMatch(/\.jpg$/);
  });
});
