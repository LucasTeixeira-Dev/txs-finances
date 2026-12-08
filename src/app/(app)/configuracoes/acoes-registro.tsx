"use client";

import { useActionState, type MouseEvent, type ReactNode } from "react";
import { Botao, Mensagem } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";

type Props = {
  nome: string;
  ativo: boolean;
  /** Server Action já ligada ao id do registro (gerenciarX.bind(null, id)) */
  gerenciar: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;
  /** formulário de edição, aberto dentro de "Editar" */
  edicao: ReactNode;
};

/**
 * Ações de um item da lista: Editar, Excluir (se ninguém usa) ou Desativar, e Reativar.
 */
export function AcoesRegistro({ nome, ativo, gerenciar, edicao }: Props) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(gerenciar, undefined);

  function confirmarExclusao(evento: MouseEvent<HTMLButtonElement>) {
    if (!window.confirm(`Excluir "${nome}"? Isso não pode ser desfeito.`)) evento.preventDefault();
  }

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <details className="group open:basis-full">
        <summary className="cursor-pointer py-2 text-sm font-medium text-emerald-700 hover:underline dark:text-emerald-400">
          <span className="group-open:hidden">Editar</span>
          <span className="hidden group-open:inline">Fechar edição</span>
        </summary>
        <div className="mt-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">{edicao}</div>
      </details>

      <form action={acao} className="flex flex-wrap items-center gap-2">
        {ativo ? (
          <Botao type="submit" name="acao" value="excluir" variante="secundario" disabled={pendente} onClick={confirmarExclusao}>
            Excluir
          </Botao>
        ) : (
          <Botao type="submit" name="acao" value="reativar" variante="secundario" disabled={pendente}>
            Reativar
          </Botao>
        )}
        {ativo && estado?.emUso && (
          <Botao type="submit" name="acao" value="desativar" disabled={pendente}>
            Desativar
          </Botao>
        )}
      </form>
      {estado?.erro && <div className="basis-full"><Mensagem tipo="erro">{estado.erro}</Mensagem></div>}
    </div>
  );
}
