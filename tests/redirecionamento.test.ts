import { describe, expect, it } from "vitest";
import { destinoSeguro } from "@/lib/redirecionamento";

const ORIGEM = "https://app.exemplo.com";
const bs = String.fromCharCode(92); // barra invertida

describe("destinoSeguro (sem open redirect)", () => {
  it("aceita caminhos do próprio site, com query", () => {
    expect(destinoSeguro("/perfil?aba=senha", ORIGEM).href).toBe(`${ORIGEM}/perfil?aba=senha`);
  });
  it("vazio ou estranho vai para o padrão", () => {
    expect(destinoSeguro(null, ORIGEM).href).toBe(`${ORIGEM}/painel`);
    expect(destinoSeguro("painel", ORIGEM).href).toBe(`${ORIGEM}/painel`);
    expect(destinoSeguro("https://evil.com", ORIGEM).href).toBe(`${ORIGEM}/painel`);
  });
  it("bloqueia os truques de outro site", () => {
    for (const truque of ["//evil.com", `/${bs}evil.com`, `/${bs}${bs}evil.com`, `/${bs}/evil.com`, "/\t/evil.com"]) {
      expect(destinoSeguro(truque, ORIGEM).origin).toBe(ORIGEM);
    }
  });
});
