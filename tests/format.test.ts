import { describe, expect, it } from "vitest";
import {
  blocosDeMeses, brl, competenciaDe, dataBR, dataSugerida, lerValorBR, mesAtual, mesDaData, mesDeCampo, mesDeData, nomeMes, num, pct, somarMeses, valorParaCampo,
} from "../src/lib/format";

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

  it("lê valores digitados no padrão brasileiro", () => {
    expect(lerValorBR("1.234,56")).toBe(1234.56);
    expect(lerValorBR("R$ 1.832,11")).toBe(1832.11);
    expect(lerValorBR("1234,5")).toBe(1234.5);
    expect(lerValorBR("1.234")).toBe(1234);
    expect(lerValorBR("1234.56")).toBe(1234.56);
    expect(lerValorBR("-50")).toBe(-50);
    expect(lerValorBR("0")).toBe(0);
  });

  it("recusa valor inválido ou vazio", () => {
    expect(lerValorBR("")).toBeNull();
    expect(lerValorBR(null)).toBeNull();
    expect(lerValorBR("abc")).toBeNull();
    expect(lerValorBR("1,2,3")).toBeNull();
    expect(lerValorBR("10,999")).toBeNull();
  });

  it("prepara o valor do banco para um campo", () => {
    expect(valorParaCampo("1234.5")).toBe("1.234,50");
    expect(valorParaCampo(0)).toBe("0,00");
    expect(valorParaCampo(null)).toBe("");
    expect(lerValorBR(valorParaCampo("98765.43"))).toBe(98765.43);
  });

  it("converte mês de campo e data em competência", () => {
    expect(mesDeCampo("2027-01")).toBe("2027-01-01");
    expect(mesDeCampo("2027-13")).toBeNull();
    expect(mesDeCampo("")).toBeNull();
    expect(mesDaData("2026-12-15")).toBe("2026-12-01");
  });

  it("sugere hoje no mês atual e o vencimento nos outros meses", () => {
    expect(dataSugerida("2026-12-01", "2026-12-10", "2026-12-15")).toBe("2026-12-15");
    expect(dataSugerida("2027-01-01", "2027-01-10", "2026-12-15")).toBe("2027-01-10");
  });

  it("navega entre meses atravessando o ano", () => {
    expect(somarMeses("2026-12-01", 1)).toBe("2027-01-01");
    expect(somarMeses("2027-01-01", -1)).toBe("2026-12-01");
    expect(nomeMes("2026-12-01")).toBe("Dez 2026");
    expect(dataBR("2026-12-15")).toBe("15/12/2026");
  });
});

describe("blocosDeMeses (baixar tudo antes de excluir)", () => {
  it("um bloco quando cabe; vários de até N meses quando não cabe", () => {
    expect(blocosDeMeses("2026-12-01", "2026-12-01", 24)).toEqual([{ de: "2026-12-01", ate: "2026-12-01" }]);
    expect(blocosDeMeses("2025-01-01", "2026-12-01", 24)).toEqual([{ de: "2025-01-01", ate: "2026-12-01" }]);
    expect(blocosDeMeses("2025-01-01", "2027-01-01", 24)).toEqual([
      { de: "2025-01-01", ate: "2026-12-01" },
      { de: "2027-01-01", ate: "2027-01-01" },
    ]);
  });
  it("data de uma conta avulsa vira o mês dela; data inválida é recusada", () => {
    expect(mesDeData("2026-12-20")).toBe("2026-12-01");
    expect(mesDeData("2028-02-29")).toBe("2028-02-01");
    expect(mesDeData("2027-02-29")).toBeNull();
    expect(mesDeData("2026-12")).toBeNull();
    expect(mesDeData("")).toBeNull();
  });
});
