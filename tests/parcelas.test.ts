import { describe, expect, it } from "vitest";
import { faturaDaParcela, primeiraFatura } from "@/lib/parcelas";

describe("primeiraFatura (mesmo cálculo do banco, C02)", () => {
  it("antes do fechamento: fatura do mês (vencimento depois do fechamento)", () => {
    expect(primeiraFatura("2026-12-03", 6, 12)).toBe("2026-12-01");
  });
  it("no dia do fechamento ou depois: fatura seguinte", () => {
    expect(primeiraFatura("2026-12-06", 6, 12)).toBe("2027-01-01");
    expect(primeiraFatura("2026-09-20", 5, 12)).toBe("2026-10-01");
  });
  it("vencimento antes do fechamento: vence no mês seguinte ao fechamento", () => {
    expect(primeiraFatura("2026-12-03", 25, 5)).toBe("2027-01-01");
  });
  it("fechamento dia 31 em fevereiro vira o último dia (28/02 já é o fechamento)", () => {
    expect(primeiraFatura("2027-02-27", 31, 10)).toBe("2027-03-01");
    expect(primeiraFatura("2027-02-28", 31, 10)).toBe("2027-04-01");
  });
});

describe("faturaDaParcela", () => {
  it("10x com 3 pagas antes: a 4/10 cai 3 meses depois da 1ª fatura", () => {
    expect(faturaDaParcela("2026-10-01", 4)).toBe("2027-01-01");
    expect(faturaDaParcela("2026-10-01", 1)).toBe("2026-10-01");
  });
});
