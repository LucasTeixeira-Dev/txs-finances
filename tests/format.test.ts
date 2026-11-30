import { describe, expect, it } from "vitest";
import { brl, competenciaDe, dataBR, mesAtual, nomeMes, num, pct, somarMeses } from "../src/lib/format";

describe("format", () => {
  it("formata reais e trata vazio", () => {
    expect(brl(1832.11).replace(/\s/g, " ")).toBe("R$ 1.832,11");
    expect(brl("13037.89").replace(/\s/g, " ")).toBe("R$ 13.037,89");
    expect(brl(null)).toBe("—");
  });

  it("formata percentual vindo do banco", () => {
    expect(pct(7.5)).toBe("7,5%");
    expect(pct(null)).toBe("—");
  });

  it("converte numeric (string) em número", () => {
    expect(num("400.00")).toBe(400);
    expect(num("")).toBeNull();
  });

  it("lê o mês da URL e cai no mês atual se inválido", () => {
    const agora = new Date("2026-12-15T12:00:00Z");
    expect(competenciaDe("2027-01", agora)).toBe("2027-01-01");
    expect(competenciaDe("2027-13", agora)).toBe("2026-12-01");
    expect(competenciaDe(undefined, agora)).toBe("2026-12-01");
  });

  it("usa o fuso de São Paulo para o mês atual", () => {
    // 01/12 às 01h UTC ainda é 30/11 em São Paulo
    expect(mesAtual(new Date("2026-12-01T01:00:00Z"))).toBe("2026-11-01");
  });

  it("navega entre meses atravessando o ano", () => {
    expect(somarMeses("2026-12-01", 1)).toBe("2027-01-01");
    expect(somarMeses("2027-01-01", -1)).toBe("2026-12-01");
    expect(nomeMes("2026-12-01")).toBe("Dez 2026");
    expect(dataBR("2026-12-15")).toBe("15/12/2026");
  });
});
