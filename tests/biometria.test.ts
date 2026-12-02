import { describe, expect, it } from "vitest";
import { dataCurta, mensagemBiometria } from "@/lib/biometria";

describe("mensagemBiometria", () => {
  it("cancelar a digital não mostra erro", () => {
    expect(mensagemBiometria({ code: "ERROR_CEREMONY_ABORTED" })).toBeNull();
    expect(mensagemBiometria({ name: "NotAllowedError" })).toBeNull();
    expect(mensagemBiometria({ code: "ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY", cause: { name: "NotAllowedError" } })).toBeNull();
  });

  it("traduz os erros do Supabase", () => {
    expect(mensagemBiometria({ code: "passkey_disabled" })).toMatch(/ainda não foi ativada/);
    expect(mensagemBiometria({ code: "webauthn_credential_exists" })).toBe("Este aparelho já está cadastrado.");
    expect(mensagemBiometria({ code: "webauthn_credential_not_found" })).toMatch(/Entre com a senha/);
    expect(mensagemBiometria({ code: "webauthn_challenge_expired" })).toMatch(/Tente de novo/);
  });

  it("erro desconhecido ou vazio cai na mensagem geral", () => {
    expect(mensagemBiometria({ code: "outra_coisa" })).toMatch(/Entre com a senha/);
    expect(mensagemBiometria(undefined)).toMatch(/Entre com a senha/);
  });
});

describe("dataCurta", () => {
  it("mostra a data no fuso de São Paulo", () => {
    expect(dataCurta("2026-12-02T01:30:00Z")).toBe("01/12/2026");
    expect(dataCurta(undefined)).toBe("");
    expect(dataCurta("lixo")).toBe("");
  });
});
