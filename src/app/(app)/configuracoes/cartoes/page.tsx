import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando, Etiqueta } from "@/components/ui";
import { getCartoes, getCasa, getContas, getMembros, type Cartao, type Conta, type Membro } from "@/lib/dados";
import { brl, pct } from "@/lib/format";
import { AcoesRegistro } from "../acoes-registro";
import { gerenciarCartao } from "./actions";
import { FormularioCartao } from "./formulario";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Cartões · Configurações" };

export default function PaginaCartoes() {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const casa = await getCasa();
  const [cartoes, contas, membros] = await Promise.all([getCartoes(casa.id), getContas(casa.id), getMembros(casa.id)]);
  // Conta de pagamento: ativas, sem as livres (o cartão é pago pelo pote)
  const contasPagamento = contas.filter((c) => c.ativa && c.tipo !== "livre");
  const ativos = cartoes.filter((k) => k.ativo);
  const inativos = cartoes.filter((k) => !k.ativo);

  return (
    <>
      <JanelaCadastro rotulo="Novo cartão">
        <FormularioCartao membros={membros} contas={contasPagamento} />
      </JanelaCadastro>

      <Card titulo={`Cartões (${ativos.length})`}>
        {ativos.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum cartão cadastrado ainda.</p>
        ) : (
          <Lista cartoes={ativos} membros={membros} contas={contas} contasPagamento={contasPagamento} />
        )}
      </Card>

      {inativos.length > 0 && (
        <Card titulo={`Inativos (${inativos.length})`}>
          <Lista cartoes={inativos} membros={membros} contas={contas} contasPagamento={contasPagamento} />
        </Card>
      )}
    </>
  );
}

type PropsLista = { cartoes: Cartao[]; membros: Membro[]; contas: Conta[]; contasPagamento: Conta[] };

function Lista({ cartoes, membros, contas, contasPagamento }: PropsLista) {
  const nomeMembro = new Map(membros.map((m) => [m.usuario_id, m.nome]));
  const nomeConta = new Map(contas.map((c) => [c.id, c.rotulo]));
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {cartoes.map((k) => {
        // A conta atual continua na lista mesmo se foi desativada, para não sumir na edição
        const opcoesConta = k.conta_pagamento_id && !contasPagamento.some((c) => c.id === k.conta_pagamento_id)
          ? [...contasPagamento, ...contas.filter((c) => c.id === k.conta_pagamento_id)]
          : contasPagamento;
        return (
          <li key={k.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1 text-sm">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {k.rotulo}
                {!k.ativo && <Etiqueta>Inativo</Etiqueta>}
              </span>
              <span className="text-zinc-500">
                Fecha dia {k.dia_fechamento} · vence dia {k.dia_vencimento}
                {k.instituicao && ` · ${k.instituicao}`}
                {k.titular_id && ` · titular: ${nomeMembro.get(k.titular_id) ?? "—"}`}
              </span>
              {k.conta_pagamento_id && (
                <span className="text-zinc-500">Pago pela conta {nomeConta.get(k.conta_pagamento_id) ?? "—"}</span>
              )}
              {k.limite === null ? (
                <span className="text-zinc-500">Sem limite informado</span>
              ) : (
                <span>
                  Limite {brl(k.limite)} · usado <strong className="tabular-nums">{brl(k.usado)}</strong> ({pct(k.pct_usado)}) ·
                  disponível <strong className="tabular-nums">{brl(k.disponivel)}</strong>
                </span>
              )}
            </div>
            <div className="sm:w-80">
              <AcoesRegistro
                nome={k.nome}
                ativo={k.ativo}
                gerenciar={gerenciarCartao.bind(null, k.id)}
                edicao={<FormularioCartao cartao={k} membros={membros} contas={opcoesConta} />}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
