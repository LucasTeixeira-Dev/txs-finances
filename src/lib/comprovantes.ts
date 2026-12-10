import "server-only";
import { assinaturaConfere, caminhoComprovante, problemaComprovante, tipoAceito } from "@/lib/comprovantes-regras";
import type { createClient } from "@/lib/supabase/server";

type Cliente = Awaited<ReturnType<typeof createClient>>;
type ErroBanco = { code?: string; message?: string } | null;

const BUCKET = "comprovantes";

/** O arquivo do campo "comprovante" (opcional): null quando não escolheram nada. */
export function arquivoDoFormulario(formData: FormData): File | null {
  const arquivo = formData.get("comprovante");
  return arquivo instanceof File && arquivo.size > 0 ? arquivo : null;
}

/**
 * Confere e envia o comprovante para a pasta da casa, com a sessão de quem está logado
 * (as políticas do Storage só deixam membros da casa gravar ali).
 */
export async function enviarComprovante(supabase: Cliente, casaId: string, arquivo: File): Promise<{ caminho: string } | { erro: string }> {
  const problema = problemaComprovante(arquivo.type, arquivo.size);
  if (problema) return { erro: problema };
  if (!tipoAceito(arquivo.type)) return { erro: "Envie uma foto ou um PDF." };
  const inicio = new Uint8Array(await arquivo.slice(0, 12).arrayBuffer());
  if (!assinaturaConfere(arquivo.type, inicio)) return { erro: "Esse arquivo não parece ser uma imagem ou um PDF válido." };

  const caminho = caminhoComprovante(casaId, crypto.randomUUID(), arquivo.type);
  const { error } = await supabase.storage.from(BUCKET).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
  if (error) return { erro: "Não foi possível enviar o comprovante. Tente de novo." };
  return { caminho };
}

/** Apaga arquivos do bucket. Se falhar, sobra só um arquivo solto (não afeta nenhum número). */
export async function apagarComprovantes(supabase: Cliente, caminhos: (string | null | undefined)[]): Promise<void> {
  const validos = caminhos.filter((c): c is string => Boolean(c));
  if (validos.length > 0) await supabase.storage.from(BUCKET).remove(validos);
}

/**
 * Envia o comprovante (se houver), grava o registro com o caminho e, se a gravação falhar, apaga o arquivo.
 * `gravar` recebe o caminho (ou null) e devolve o erro do banco.
 */
export async function gravarComComprovante(
  supabase: Cliente, casaId: string, formData: FormData, gravar: (caminho: string | null) => PromiseLike<{ error: ErroBanco }>,
): Promise<{ erroArquivo?: string; error: ErroBanco }> {
  const arquivo = arquivoDoFormulario(formData);
  let caminho: string | null = null;
  if (arquivo) {
    const enviado = await enviarComprovante(supabase, casaId, arquivo);
    if ("erro" in enviado) return { erroArquivo: enviado.erro, error: null };
    caminho = enviado.caminho;
  }
  const { error } = await gravar(caminho);
  if (error) await apagarComprovantes(supabase, [caminho]);
  return { error };
}

/** URL assinada de curta duração para abrir o comprovante (o bucket não é público). */
export async function urlComprovante(supabase: Cliente, caminho: string): Promise<string | null> {
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(caminho, 60);
  return data?.signedUrl ?? null;
}

/** Todos os arquivos da pasta da casa (para apagar junto com a carteira). */
export async function arquivosDaCasa(supabase: Cliente, casaId: string): Promise<string[]> {
  const caminhos: string[] = [];
  for (let pagina = 0; ; pagina++) {
    const { data, error } = await supabase.storage.from(BUCKET).list(casaId, { limit: 1000, offset: pagina * 1000 });
    if (error || !data?.length) break;
    caminhos.push(...data.map((a) => `${casaId}/${a.name}`));
    if (data.length < 1000) break;
  }
  return caminhos;
}
