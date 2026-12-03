"use client";

import { useActionState, useState } from "react";
import { Botao, Campo, Mensagem } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { excluirCarteira } from "@/lib/acoes-carteira";

export type Download = { rotulo: string; href: string };

/** Zona de perigo (só admin): sugere baixar tudo e pede o nome da carteira para confirmar. */
export function ExcluirCarteira({ nome, downloads }: { nome: string; downloads: Download[] }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(excluirCarteira, undefined);
  const [digitado, setDigitado] = useState(estado?.valores?.nome ?? "");
  const confere = digitado.trim() === nome.trim();

  return (
    <form action={acao} className="flex flex-col gap-4 text-sm">
      <p>
        Apaga a carteira <strong>{nome}</strong> para todos os membros, com tudo o que tem dentro: contas, lançamentos,
        cartões, dívidas, metas, caixinhas, planejamento e histórico de alterações. <strong>Não dá para desfazer.</strong> As
        contas de login das pessoas continuam; elas só deixam de ver esta carteira.
      </p>

      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
        <span className="font-medium">Antes, baixe uma cópia completa (todas as seções, todos os meses com dados):</span>
        <ul className="flex flex-col gap-1">
          {downloads.map((d) => (
            <li key={d.href}>
              <a href={d.href} download className="text-emerald-700 underline underline-offset-2 hover:text-emerald-800 dark:text-emerald-400">
                Baixar tudo em xlsx · {d.rotulo}
              </a>
            </li>
          ))}
        </ul>
        {downloads.length > 1 && <span className="text-xs text-zinc-500">A exportação vai até 24 meses por arquivo, por isso são {downloads.length} arquivos.</span>}
      </div>

      <Campo rotulo={`Para confirmar, digite o nome da carteira: ${nome}`} id="excluir-nome" name="nome" autoComplete="off"
        value={digitado} onChange={(e) => setDigitado(e.target.value)} />
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Botao type="submit" disabled={!confere || pendente}
        className="self-start bg-red-700 hover:bg-red-800 disabled:bg-red-700/40">
        {pendente ? "Excluindo…" : "Excluir carteira para sempre"}
      </Botao>
    </form>
  );
}
