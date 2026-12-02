"use client";

import { useActionState, useState, type MouseEvent } from "react";
import { Botao, Etiqueta, Mensagem, QuadradoCor } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Categoria } from "@/lib/dados";
import { gerenciarCategoria } from "./actions";
import { FormularioCategoria } from "./formulario";

type Props = {
  pai: Categoria;
  /** subcategorias ativas, listadas abaixo da principal */
  filhas: Categoria[];
  /** total de subcategorias, inclusive as inativas (todas saem junto ao excluir a principal) */
  totalFilhas: number;
  principais: Categoria[];
};

const botaoIcone =
  "flex size-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-100";

function Icone({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-4">
      <path d={d} />
    </svg>
  );
}
const LAPIS = "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z";
const LIXEIRA = "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6";

/**
 * Uma categoria principal e as subcategorias dela.
 * As subcategorias aparecem enxutas; o lápis e a lixeira de cada uma só surgem com "Editar" aberto na principal.
 */
export function GrupoCategoria({ pai, filhas, totalFilhas, principais }: Props) {
  const [editando, setEditando] = useState(false);
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(gerenciarCategoria.bind(null, pai.id), undefined);

  function confirmar(evento: MouseEvent<HTMLButtonElement>) {
    const texto = totalFilhas > 0
      ? `Excluir "${pai.nome}" e ${totalFilhas === 1 ? "a subcategoria dela" : `as ${totalFilhas} subcategorias dela`}? Isso não pode ser desfeito.`
      : `Excluir "${pai.nome}"? Isso não pode ser desfeito.`;
    if (!window.confirm(texto)) evento.preventDefault();
  }

  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
          <QuadradoCor cor={pai.cor} />
          {pai.nome}
          {pai.tipo === "despesa" && pai.essencial && <Etiqueta>Essencial</Etiqueta>}
        </span>
        <form action={acao} className="flex items-center gap-2">
          <button type="button" onClick={() => setEditando((e) => !e)} aria-expanded={editando}
            className="px-2 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400">
            {editando ? "Fechar edição" : "Editar"}
          </button>
          <Botao type="submit" name="acao" value="excluir" variante="secundario" disabled={pendente} onClick={confirmar}>
            Excluir
          </Botao>
          {estado?.emUso && (
            <Botao type="submit" name="acao" value="desativar" disabled={pendente}>Desativar</Botao>
          )}
        </form>
      </div>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}

      {editando && (
        <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <FormularioCategoria categoria={pai} principais={principais} temFilhas={totalFilhas > 0} />
        </div>
      )}

      {filhas.length > 0 && (
        <ul className="ml-1 flex flex-col border-l-2 border-zinc-200 pl-4 dark:border-zinc-800">
          {filhas.map((f) => <Subcategoria key={f.id} c={f} editando={editando} principais={principais} />)}
        </ul>
      )}
    </li>
  );
}

function Subcategoria({ c, editando, principais }: { c: Categoria; editando: boolean; principais: Categoria[] }) {
  const [aberta, setAberta] = useState(false);
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(gerenciarCategoria.bind(null, c.id), undefined);

  function confirmar(evento: MouseEvent<HTMLButtonElement>) {
    if (!window.confirm(`Excluir a subcategoria "${c.nome}"? Isso não pode ser desfeito.`)) evento.preventDefault();
  }

  return (
    <li className="flex flex-col gap-2 py-1">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm">
          <QuadradoCor cor={c.cor} />
          {c.nome}
          {c.tipo === "despesa" && c.essencial && <Etiqueta>Essencial</Etiqueta>}
        </span>
        {editando && (
          <form action={acao} className="flex items-center gap-1">
            <button type="button" onClick={() => setAberta((a) => !a)} aria-expanded={aberta}
              aria-label={`Editar ${c.nome}`} title="Editar" className={botaoIcone}>
              <Icone d={LAPIS} />
            </button>
            <button type="submit" name="acao" value="excluir" onClick={confirmar} disabled={pendente}
              aria-label={`Excluir ${c.nome}`} title="Excluir" className={`${botaoIcone} hover:text-red-700 dark:hover:text-red-400`}>
              <Icone d={LIXEIRA} />
            </button>
            {estado?.emUso && (
              <Botao type="submit" name="acao" value="desativar" variante="secundario" disabled={pendente}>Desativar</Botao>
            )}
          </form>
        )}
      </div>
      {editando && estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {editando && aberta && (
        <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <FormularioCategoria categoria={c} principais={principais} />
        </div>
      )}
    </li>
  );
}
