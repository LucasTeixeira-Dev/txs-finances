/**
 * Entrar com biometria (passkey / WebAuthn) pelo Supabase Auth.
 * Aqui ficam só as partes puras (testáveis): as mensagens de erro e a data.
 */

type ErroBiometria = { code?: unknown; name?: unknown; cause?: unknown } | null | undefined;

const CANCELADO = new Set(["NotAllowedError", "AbortError"]);

function nomeDaCausa(causa: unknown): string | undefined {
  return causa && typeof causa === "object" && "name" in causa && typeof causa.name === "string" ? causa.name : undefined;
}

/**
 * Traduz o erro do Supabase ou do navegador.
 * Devolve `null` quando a própria pessoa cancelou (fechou o aviso da digital): aí não há o que mostrar.
 */
export function mensagemBiometria(erro: ErroBiometria): string | null {
  const codigo = typeof erro?.code === "string" ? erro.code : "";
  if (codigo === "ERROR_CEREMONY_ABORTED" || CANCELADO.has(String(erro?.name)) || CANCELADO.has(nomeDaCausa(erro?.cause) ?? "")) {
    return null;
  }
  switch (codigo) {
    case "passkey_disabled":
      return "A entrada com biometria ainda não foi ativada no servidor.";
    case "webauthn_credential_exists":
    case "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED":
      return "Este aparelho já está cadastrado.";
    case "webauthn_credential_not_found":
      return "Essa biometria não está mais cadastrada. Entre com a senha e ative de novo no Perfil.";
    case "webauthn_challenge_expired":
    case "webauthn_challenge_not_found":
      return "Demorou demais para confirmar. Tente de novo.";
    case "too_many_passkeys":
      return "Você chegou ao limite de aparelhos. Remova um no Perfil antes de cadastrar outro.";
    case "email_not_confirmed":
      return "Confirme o seu e-mail antes de usar a biometria.";
    case "ERROR_INVALID_DOMAIN":
    case "ERROR_INVALID_RP_ID":
      return "A biometria só funciona pelo endereço oficial do app (https).";
    default:
      return "Não foi possível usar a biometria agora. Entre com a senha.";
  }
}

/** O navegador sabe usar passkeys? (no servidor, ou em navegador antigo, não) */
export function temSuporteBiometria(): boolean {
  return typeof window !== "undefined" && typeof window.PublicKeyCredential === "function" && window.isSecureContext;
}

export function dataCurta(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
