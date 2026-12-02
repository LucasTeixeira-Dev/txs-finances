import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Confere o cabeçalho `Authorization: Bearer <CRON_SECRET>` que a Vercel manda no cron.
 * Sem segredo configurado, nada passa. A comparação leva o mesmo tempo acerte ou erre
 * (compara os hashes, que têm sempre o mesmo tamanho).
 */
export function segredoConfere(cabecalho: string | null, segredo: string | undefined): boolean {
  if (!segredo || !cabecalho) return false;
  const hash = (texto: string) => createHash("sha256").update(texto).digest();
  return timingSafeEqual(hash(cabecalho), hash(`Bearer ${segredo}`));
}
