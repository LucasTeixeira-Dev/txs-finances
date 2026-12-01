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

export type GrupoOpcoes = { rotulo: string; opcoes: { valor: string; rotulo: string }[] };

/** Escolher um item (com grupos) e informar um valor. Ex.: planejar um item que ainda não está no orçamento. */
export function FormularioItemValor({ acao: acaoServidor, grupos, rotuloItem, rotuloValor, botao = "Salvar" }: {
  acao: Acao; grupos: GrupoOpcoes[]; rotuloItem: string; rotuloValor: string; botao?: string;
}) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  const v = estado?.valores;
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${p}-item`} className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700 dark:text-zinc-300">{rotuloItem}</span>
          <select id={`${p}-item`} name="item" required defaultValue={v?.item ?? ""}
            className="h-10 rounded-lg border border-zinc-300 bg-white px-3 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
            <option value="" disabled>Escolha</option>
            {grupos.filter((g) => g.opcoes.length > 0).map((g) => (
              <optgroup key={g.rotulo} label={g.rotulo}>
                {g.opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <Campo rotulo={rotuloValor} id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder="0,00" defaultValue={v?.valor ?? ""} />
      </div>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : botao}</Botao>
    </form>
  );
}

/** Um botão que dispara uma ação e mostra o resultado (ex.: "Copiar do mês anterior"). */
export function BotaoAcao({ acao: acaoServidor, rotulo, variante = "secundario" }: { acao: Acao; rotulo: string; variante?: "primario" | "secundario" }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Botao type="submit" variante={variante} disabled={pendente} className="self-start">{pendente ? "Aguarde…" : rotulo}</Botao>
      <Retorno estado={estado} />
    </form>
  );
}
