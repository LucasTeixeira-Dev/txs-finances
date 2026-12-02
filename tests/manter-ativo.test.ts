import { describe, expect, it } from "vitest";
import { segredoConfere } from "@/lib/manter-ativo";

describe("segredoConfere", () => {
  it("aceita só o Bearer com o segredo certo", () => {
    expect(segredoConfere("Bearer abc123", "abc123")).toBe(true);
    expect(segredoConfere("Bearer errado", "abc123")).toBe(false);
    expect(segredoConfere("abc123", "abc123")).toBe(false);
  });

  it("sem segredo configurado ou sem cabeçalho, nada passa", () => {
    expect(segredoConfere("Bearer ", "")).toBe(false);
    expect(segredoConfere("Bearer undefined", undefined)).toBe(false);
    expect(segredoConfere(null, "abc123")).toBe(false);
  });
});
