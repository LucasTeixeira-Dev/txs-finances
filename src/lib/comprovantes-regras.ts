/**
 * Comprovantes de pagamento: regras usadas no navegador (antes de enviar) e no servidor (antes de gravar).
 * O banco confere de novo: bucket privado de até 4 MB, caminho na pasta da casa e cota de 100 MB por casa.
 */

/** Maior arquivo aceito (o bucket tem o mesmo limite; a Vercel aceita até 4,5 MB por requisição). */
export const MAX_COMPROVANTE = 4 * 1024 * 1024;

/** Foto original aceita antes de reduzir no navegador. */
export const MAX_FOTO_ORIGINAL = 30 * 1024 * 1024;

/** Lado maior da foto depois de reduzida: o texto de um comprovante continua legível. */
export const LADO_MAX_FOTO = 1600;

export const EXTENSOES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

export type TipoComprovante = keyof typeof EXTENSOES;

export function tipoAceito(tipo: string): tipo is TipoComprovante {
  return Object.hasOwn(EXTENSOES, tipo);
}

/** Mensagem para o usuário, ou null se o arquivo serve. */
export function problemaComprovante(tipo: string, tamanho: number): string | null {
  if (!tipoAceito(tipo)) return "Envie uma foto (JPG, PNG ou WebP) ou um PDF.";
  if (tamanho <= 0) return "O arquivo está vazio.";
  if (tamanho > MAX_COMPROVANTE) return tipo === "application/pdf" ? "PDF maior que 4 MB. Envie uma foto do comprovante." : "Arquivo maior que 4 MB.";
  return null;
}

/** Os primeiros bytes batem com o tipo informado? (evita, por exemplo, uma página HTML enviada como "imagem") */
export function assinaturaConfere(tipo: TipoComprovante, b: Uint8Array): boolean {
  const comeca = (...bytes: number[]) => bytes.every((x, i) => b[i] === x);
  switch (tipo) {
    case "image/jpeg": return comeca(0xff, 0xd8, 0xff);
    case "image/png": return comeca(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case "image/webp": return comeca(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
    case "application/pdf": return comeca(0x25, 0x50, 0x44, 0x46, 0x2d); // %PDF-
  }
}

/** Tamanho da foto reduzida: o lado maior vira LADO_MAX_FOTO, sem aumentar foto pequena. */
export function dimensoesReduzidas(largura: number, altura: number, max = LADO_MAX_FOTO): { largura: number; altura: number } {
  const escala = Math.min(1, max / Math.max(largura, altura));
  return { largura: Math.max(1, Math.round(largura * escala)), altura: Math.max(1, Math.round(altura * escala)) };
}

/** Caminho no bucket: sempre direto na pasta da casa, com nome aleatório. */
export function caminhoComprovante(casaId: string, nome: string, tipo: TipoComprovante): string {
  return `${casaId}/${nome}.${EXTENSOES[tipo]}`;
}
