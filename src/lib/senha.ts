/**
 * Regra de senha (criar conta, nova senha e trocar senha).
 * Os mesmos critérios devem estar ligados no Supabase (Auth → Email → Password requirements:
 * "Lowercase, uppercase letters, digits and symbols", mínimo 8), que é quem garante de verdade.
 * O login ("Entrar") não aplica a regra: senhas antigas continuam valendo até serem trocadas.
 */

/** Símbolos aceitos pelo Supabase como "caractere especial". */
export const SIMBOLOS = String.raw`!@#$%^&*()_+-=[]{};'\:"|<>?,./` + "`~";

export const REGRAS_SENHA = [
  { id: "tamanho", rotulo: "8 caracteres ou mais", ok: (s: string) => s.length >= 8 },
  { id: "maiuscula", rotulo: "uma letra maiúscula", ok: (s: string) => /[A-Z]/.test(s) },
  { id: "minuscula", rotulo: "uma letra minúscula", ok: (s: string) => /[a-z]/.test(s) },
  { id: "numero", rotulo: "um número", ok: (s: string) => /[0-9]/.test(s) },
  { id: "especial", rotulo: "um caractere especial (! @ # $ % & * …)", ok: (s: string) => [...s].some((c) => SIMBOLOS.includes(c)) },
] as const;

export const SENHA_MAX = 72;

/** Primeira regra que falta, como mensagem; null se a senha serve. */
export function validarSenha(senha: string): string | null {
  if (senha.length > SENHA_MAX) return `A senha pode ter no máximo ${SENHA_MAX} caracteres.`;
  const falta = REGRAS_SENHA.filter((r) => !r.ok(senha));
  if (falta.length === 0) return null;
  return `A senha precisa ter: ${falta.map((r) => r.rotulo).join(", ")}.`;
}
