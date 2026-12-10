"use client";

import { useActionState, useId, useState, type ChangeEvent } from "react";
import { BotaoExcluir, Retorno, type Acao } from "@/components/formularios";
import { Botao, Dica } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { dimensoesReduzidas, MAX_COMPROVANTE, MAX_FOTO_ORIGINAL, problemaComprovante } from "@/lib/comprovantes-regras";

function paraBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
}

/**
 * Reduz a foto para no máximo 1600 px em JPEG (uns 200–300 KB), no próprio aparelho.
 * Redesenhar no canvas também descarta os metadados da foto (EXIF, inclusive a localização GPS).
 */
async function reduzirFoto(arquivo: File): Promise<File> {
  const imagem = await createImageBitmap(arquivo); // já respeita a rotação da câmera
  const { largura, altura } = dimensoesReduzidas(imagem.width, imagem.height);
  const canvas = document.createElement("canvas");
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff"; // PNG com fundo transparente não fica preto no JPEG
  ctx.fillRect(0, 0, largura, altura);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  const blob = await paraBlob(canvas);
  if (!blob) throw new Error("blob");
  return new File([blob], "comprovante.jpg", { type: "image/jpeg" });
}

function tamanho(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/**
 * Campo "Comprovante (foto ou PDF, opcional)". No celular, oferece a câmera ou a galeria.
 * A foto é reduzida antes de enviar; o PDF vai como está (até 4 MB). Arquivo que não serve é tirado do campo.
 */
export function CampoComprovante({ obrigatorio = false }: { obrigatorio?: boolean }) {
  const id = useId();
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const entrada = e.currentTarget;
    const arquivo = entrada.files?.[0];
    setAviso(null);
    if (!arquivo) return;
    const recusar = (texto: string) => {
      entrada.value = "";
      setAviso({ tipo: "erro", texto });
    };

    if (arquivo.type.startsWith("image/")) {
      if (arquivo.size > MAX_FOTO_ORIGINAL) return recusar("Foto muito grande. Escolha uma de até 30 MB.");
      setAviso({ tipo: "ok", texto: "Preparando a foto…" });
      try {
        const reduzida = await reduzirFoto(arquivo);
        const lista = new DataTransfer();
        lista.items.add(reduzida);
        entrada.files = lista.files;
        setAviso({ tipo: "ok", texto: `Foto pronta (${tamanho(reduzida.size)}).` });
      } catch {
        // Não deu para abrir aqui (ex.: HEIC no computador): vai a original, se o tipo e o tamanho servirem
        const problema = problemaComprovante(arquivo.type, arquivo.size);
        if (problema) return recusar("Não consegui abrir essa foto. Use JPG, PNG ou WebP, ou envie um PDF.");
        setAviso({ tipo: "ok", texto: `Arquivo pronto (${tamanho(arquivo.size)}).` });
      }
      return;
    }
    const problema = problemaComprovante(arquivo.type, arquivo.size);
    if (problema) return recusar(problema);
    setAviso({ tipo: "ok", texto: `PDF pronto (${tamanho(arquivo.size)}).` });
  }

  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm sm:col-span-2">
      <span className="font-medium text-zinc-700 dark:text-zinc-300">Comprovante (foto ou PDF{obrigatorio ? "" : ", opcional"})</span>
      <input id={id} name="comprovante" type="file" accept="image/*,application/pdf" required={obrigatorio} onChange={escolher}
        className="text-sm text-zinc-700 file:mr-3 file:h-10 file:cursor-pointer file:rounded-lg file:border file:border-zinc-300 file:bg-white file:px-4 file:text-sm file:font-medium file:text-zinc-800 hover:file:bg-zinc-50 dark:text-zinc-300 dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-100" />
      {aviso && (
        <span role={aviso.tipo === "erro" ? "alert" : "status"}
          className={`text-xs ${aviso.tipo === "erro" ? "text-red-700 dark:text-red-400" : "text-zinc-500"}`}>
          {aviso.texto}
        </span>
      )}
      <span className="sr-only">Tamanho máximo: {tamanho(MAX_COMPROVANTE)}.</span>
    </label>
  );
}

/** Anexar, trocar ou remover o comprovante de um lançamento já registrado. */
export function FormularioComprovante({ acao: acaoServidor, remover, temComprovante }: { acao: Acao; remover: Acao; temComprovante: boolean }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  return (
    <div className="flex flex-col gap-3">
      <form action={acao} className="flex flex-col gap-3">
        <CampoComprovante obrigatorio />
        <Dica>Só quem participa desta carteira vê o comprovante. Excluir o lançamento apaga o arquivo junto.</Dica>
        <Retorno estado={estado} />
        <Botao type="submit" disabled={pendente} className="self-start">
          {pendente ? "Enviando…" : temComprovante ? "Trocar comprovante" : "Anexar comprovante"}
        </Botao>
      </form>
      {temComprovante && <BotaoExcluir acao={remover} rotulo="Remover comprovante" confirmacao="Remover o comprovante deste lançamento? O arquivo é apagado." />}
    </div>
  );
}
