"use client";

import { useActionState, useId } from "react";
import { Retorno } from "@/components/formularios";
import { Botao, Caixa, Campo, Dica, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Opcao } from "@/lib/cadastros";
import type { Meta } from "@/lib/dados";
import { valorParaCampo } from "@/lib/format";
import { salvarMeta } from "./actions";

/** Nova meta ou edição (RF20). Uma delas pode ser a reserva de emergência. */
export function FormularioMeta({ meta: m, contas }: { meta?: Meta; contas: Opcao[] }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarMeta, undefined);
  const p = useId();
  const v = estado?.valores;
  return (
    <form action={acao} className="flex flex-col gap-4">
      {m && <input type="hidden" name="id" value={m.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" id={`${p}-nome`} name="nome" required maxLength={60} placeholder="Ex.: Reserva de emergência, Viagem"
          defaultValue={v?.nome ?? m?.nome ?? ""} />
        <Campo rotulo="Valor-alvo (R$, opcional)" id={`${p}-alvo`} name="valor_alvo" inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor_alvo ?? valorParaCampo(m?.valor_alvo)} />
        <Campo rotulo="Data-alvo (opcional)" id={`${p}-data`} name="data_alvo" type="date" defaultValue={v?.data_alvo ?? m?.data_alvo ?? ""} />
        <Selecao rotulo="Onde o dinheiro fica (opcional)" id={`${p}-conta`} name="conta_id" defaultValue={v?.conta_id ?? m?.conta_id ?? ""}>
          <option value="">Não informar</option>
          {contas.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </Selecao>
        <Campo rotulo="Já guardado antes (R$)" id={`${p}-saldo`} name="saldo_inicial" inputMode="decimal" placeholder="0,00"
          defaultValue={v?.saldo_inicial ?? valorParaCampo(m?.saldo_inicial)} />
        <Campo rotulo="Prioridade (opcional)" id={`${p}-prioridade`} name="prioridade" type="number" min={1} max={99}
          defaultValue={v?.prioridade ?? m?.prioridade ?? ""} />
        <div className="flex items-end pb-2">
          <Caixa rotulo="É a reserva de emergência" id={`${p}-reserva`} name="reserva_emergencia"
            defaultChecked={v ? v.reserva_emergencia === "on" : (m?.reserva_emergencia ?? false)} />
        </div>
      </div>
      <Dica>Com valor e data-alvo, a plataforma calcula quanto guardar por mês. A reserva de emergência aparece no topo desta tela, em meses de gastos essenciais.</Dica>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : m ? "Salvar alterações" : "Criar meta"}</Botao>
    </form>
  );
}
