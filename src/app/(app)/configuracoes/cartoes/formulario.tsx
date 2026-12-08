"use client";

import { useActionState, useId } from "react";
import { Botao, Campo, Dica, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { DIAS_DO_MES } from "@/lib/cadastros";
import type { Cartao, Conta, Membro } from "@/lib/dados";
import { valorParaCampo } from "@/lib/format";
import { salvarCartao } from "./actions";

type Props = { cartao?: Cartao; membros: Membro[]; contas: Conta[] };

/** Criar (sem `cartao`) ou editar um cartão. */
export function FormularioCartao({ cartao, membros, contas }: Props) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarCartao, undefined);
  const p = useId();
  const v = estado?.valores;
  const diasTravados = cartao?.tem_compras ?? false;

  return (
    <form action={acao} className="flex flex-col gap-4">
      {cartao && <input type="hidden" name="id" value={cartao.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" id={`${p}-nome`} name="nome" required maxLength={60} defaultValue={v?.nome ?? cartao?.nome ?? ""} />
        <Campo rotulo="Instituição (opcional)" id={`${p}-instituicao`} name="instituicao" maxLength={60}
          defaultValue={v?.instituicao ?? cartao?.instituicao ?? ""} />
        <Selecao rotulo="Titular (opcional)" id={`${p}-titular`} name="titular_id" defaultValue={v?.titular_id ?? cartao?.titular_id ?? ""}>
          <option value="">Sem titular definido</option>
          {membros.map((m) => (
            <option key={m.usuario_id} value={m.usuario_id}>{m.nome}</option>
          ))}
        </Selecao>
        <Campo rotulo="Limite (R$, opcional)" id={`${p}-limite`} name="limite" inputMode="decimal" placeholder="0,00"
          defaultValue={v?.limite ?? valorParaCampo(cartao?.limite)} />
        {diasTravados ? (
          <>
            {/* readOnly (e não disabled) para o valor continuar indo no formulário */}
            <Campo rotulo="Dia de fechamento" id={`${p}-fechamento`} name="dia_fechamento" readOnly value={cartao?.dia_fechamento} />
            <Campo rotulo="Dia de vencimento" id={`${p}-vencimento`} name="dia_vencimento" readOnly value={cartao?.dia_vencimento} />
          </>
        ) : (
          <>
            <Selecao rotulo="Dia de fechamento" id={`${p}-fechamento`} name="dia_fechamento" required
              defaultValue={v?.dia_fechamento ?? cartao?.dia_fechamento ?? ""}>
              <option value="" disabled>Escolha</option>
              {DIAS_DO_MES.map((d) => <option key={d} value={d}>{d}</option>)}
            </Selecao>
            <Selecao rotulo="Dia de vencimento" id={`${p}-vencimento`} name="dia_vencimento" required
              defaultValue={v?.dia_vencimento ?? cartao?.dia_vencimento ?? ""}>
              <option value="" disabled>Escolha</option>
              {DIAS_DO_MES.map((d) => <option key={d} value={d}>{d}</option>)}
            </Selecao>
          </>
        )}
        <Selecao rotulo="Conta de pagamento (opcional)" id={`${p}-conta`} name="conta_pagamento_id"
          defaultValue={v?.conta_pagamento_id ?? cartao?.conta_pagamento_id ?? ""}>
          <option value="">Escolher na hora de pagar</option>
          {contas.map((c) => (
            <option key={c.id} value={c.id}>{c.rotulo}{c.ativa ? "" : " (inativa)"}</option>
          ))}
        </Selecao>
      </div>
      <Dica>
        {diasTravados
          ? "Este cartão já tem compras, então fechamento e vencimento ficam fixos. Se mudaram no banco, cadastre um cartão novo."
          : "Compra feita no dia do fechamento já cai na fatura seguinte."}
      </Dica>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : cartao ? "Salvar alterações" : "Criar cartão"}
      </Botao>
    </form>
  );
}
