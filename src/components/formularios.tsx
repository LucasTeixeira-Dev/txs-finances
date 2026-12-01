"use client";

/** Formulários pequenos e genéricos, ligados a uma Server Action já "bind"ada no servidor. */

import { useActionState, useId, type MouseEvent, type ReactNode } from "react";
import { Botao, Campo, Dica, Mensagem } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";

export type Acao = (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;

export function Retorno({ estado }: { estado: EstadoForm }) {
  return (
    <>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
    </>
  );
}

/** Um campo de valor em R$ (ex.: planejado do orçamento, valor informado pelo banco). Vazio pode ter significado. */
export function FormularioValor({ acao: acaoServidor, rotulo, valorAtual, dica, botao = "Salvar" }: {
  acao: Acao; rotulo: string; valorAtual: string; dica?: ReactNode; botao?: string;
}) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Campo rotulo={rotulo} id={`${p}-valor`} name="valor" inputMode="decimal" placeholder="0,00"
        defaultValue={estado?.valores?.valor ?? valorAtual} />
      {dica && <Dica>{dica}</Dica>}
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : botao}</Botao>
    </form>
  );
}

/** Botão de excluir com confirmação. */
export function BotaoExcluir({ acao: acaoServidor, confirmacao, rotulo = "Excluir" }: { acao: Acao; confirmacao: string; rotulo?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  function confirmar(evento: MouseEvent<HTMLButtonElement>) {
    if (!window.confirm(confirmacao)) evento.preventDefault();
  }
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Botao type="submit" variante="secundario" disabled={pendente} onClick={confirmar} className="self-start">{rotulo}</Botao>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
    </form>
  );
}
