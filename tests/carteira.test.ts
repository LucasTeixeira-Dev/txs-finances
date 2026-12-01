import { describe, expect, it } from "vitest";
import { iniciais } from "../src/lib/carteira";

describe("iniciais do avatar", () => {
  it("usa o primeiro e o último nome", () => {
    expect(iniciais("Ana Souza")).toBe("AS");
    expect(iniciais("  leo  da   silva martins ")).toBe("LM");
  });
  it("um nome só vira uma letra", () => {
    expect(iniciais("ana")).toBe("A");
  });
  it("acentos e vazio", () => {
    expect(iniciais("Érica Ândrade")).toBe("ÉÂ");
    expect(iniciais("   ")).toBe("?");
  });
});
