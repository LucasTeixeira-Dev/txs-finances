"use client";

import { useRef, useState, useTransition } from "react";
import { Avatar, Botao, Mensagem } from "@/components/ui";
import { removerFoto, salvarFoto } from "@/lib/acoes-carteira";
import { caminhoFoto, LADO_FOTO, MAX_ORIGINAL, recorteQuadrado } from "@/lib/imagem";
import { createClient } from "@/lib/supabase/client";

type Retorno = { erro?: string; ok?: string } | null | undefined;

function paraBlob(canvas: HTMLCanvasElement, tipo: string): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, tipo, 0.85));
}

/**
 * Corta a foto em quadrado e reduz para 256×256 no próprio navegador antes de enviar.
 * Redesenhar no canvas também descarta os metadados da foto original (EXIF, inclusive a localização GPS).
 */
async function prepararFoto(arquivo: File): Promise<Blob> {
  const imagem = await createImageBitmap(arquivo); // já respeita a rotação da câmera
  const { sx, sy, lado } = recorteQuadrado(imagem.width, imagem.height);
  const canvas = document.createElement("canvas");
  canvas.width = LADO_FOTO;
  canvas.height = LADO_FOTO;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(imagem, sx, sy, lado, lado, 0, 0, LADO_FOTO, LADO_FOTO);
  imagem.close();
  // WebP quando o navegador sabe gerar; senão, JPEG
  const webp = await paraBlob(canvas, "image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await paraBlob(canvas, "image/jpeg");
  if (!jpeg) throw new Error("blob");
  return jpeg;
}

export function EditorFoto({ usuarioId, nome, cor, foto }: { usuarioId: string; nome: string; cor: string; foto: string | null }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [retorno, setRetorno] = useState<Retorno>(null);
  const [pendente, iniciar] = useTransition();

  function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setRetorno(null);
    iniciar(async () => {
      if (arquivo.size > MAX_ORIGINAL) {
        setRetorno({ erro: "Imagem muito grande. Escolha uma de até 15 MB." });
        return;
      }
      let blob: Blob;
      try {
        blob = await prepararFoto(arquivo);
      } catch {
        setRetorno({ erro: "Não consegui abrir essa imagem. Use uma foto JPG, PNG ou WebP." });
        return;
      }
      const caminho = caminhoFoto(usuarioId, Date.now(), blob.type === "image/webp" ? "webp" : "jpg");
      const supabase = createClient();
      const { error } = await supabase.storage
        .from("avatares")
        .upload(caminho, blob, { contentType: blob.type, cacheControl: "3600", upsert: false });
      if (error) {
        setRetorno({ erro: "Não foi possível enviar a foto. Tente de novo." });
        return;
      }
      setRetorno(await salvarFoto(caminho));
    });
    if (entrada.current) entrada.current.value = ""; // permite escolher a mesma foto de novo
  }

  function remover() {
    setRetorno(null);
    iniciar(async () => setRetorno(await removerFoto()));
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Avatar nome={nome} cor={cor} foto={foto} tamanho="lg" />
        <input ref={entrada} id="perfil-foto" type="file" accept="image/jpeg,image/png,image/webp,image/*" className="sr-only"
          onChange={(e) => escolher(e.target.files?.[0])} disabled={pendente} />
        <Botao type="button" variante="secundario" disabled={pendente} onClick={() => entrada.current?.click()}>
          {pendente ? "Enviando…" : foto ? "Trocar foto" : "Adicionar foto"}
        </Botao>
        {foto && (
          <Botao type="button" variante="secundario" disabled={pendente} onClick={remover}>Remover foto</Botao>
        )}
      </div>
      {retorno?.erro && <Mensagem tipo="erro">{retorno.erro}</Mensagem>}
      {retorno?.ok && <Mensagem tipo="ok">{retorno.ok}</Mensagem>}
      <p className="text-xs text-zinc-500">
        A foto é cortada em quadrado e reduzida no seu aparelho antes de enviar, sem a localização e outros dados escondidos
        da imagem. Só quem divide alguma carteira com você consegue ver.
      </p>
    </div>
  );
}
