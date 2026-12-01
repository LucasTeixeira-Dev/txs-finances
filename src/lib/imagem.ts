/** Foto de perfil: recorte quadrado central, reduzido para LADO_FOTO × LADO_FOTO no navegador. */
export const LADO_FOTO = 256;

/** Maior arquivo original aceito antes de reduzir (a foto enviada fica com 20 a 40 KB). */
export const MAX_ORIGINAL = 15 * 1024 * 1024;

/** O maior quadrado no centro da imagem: de onde cortar e o tamanho do lado. */
export function recorteQuadrado(largura: number, altura: number): { sx: number; sy: number; lado: number } {
  const lado = Math.min(largura, altura);
  return { sx: Math.floor((largura - lado) / 2), sy: Math.floor((altura - lado) / 2), lado };
}

/** Caminho no bucket: sempre na pasta da própria pessoa, nome novo a cada envio (evita cache da foto antiga). */
export function caminhoFoto(usuarioId: string, agora: number, extensao: "webp" | "jpg"): string {
  return `${usuarioId}/${agora}.${extensao}`;
}

/** Confere se um caminho recebido do navegador é mesmo uma foto da pasta dessa pessoa. */
export function caminhoFotoValido(usuarioId: string, caminho: string): boolean {
  return new RegExp(String.raw`^${usuarioId}/\d{10,16}\.(webp|jpg)$`).test(caminho);
}
