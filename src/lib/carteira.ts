/** Nome do cookie que guarda a carteira ativa (só o id; quem decide o acesso é o RLS). */
export const COOKIE_CARTEIRA = "txs_carteira";

/** Iniciais para o avatar: primeira letra do primeiro e do último nome ("Ana Souza" → "AS"). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0];
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : "";
  return (primeira + ultima).toLocaleUpperCase("pt-BR");
}
