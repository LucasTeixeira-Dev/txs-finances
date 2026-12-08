import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando, Etiqueta, BlocoGrupo } from "@/components/ui";
import { getCartoes, getCasa, getContas, getMembros, getUsuario, type Cartao, type Conta, type Membro } from "@/lib/dados";
import { agruparPorTitular } from "@/lib/cadastros";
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
  const [usuario, cartoes, contas, membros] = await Promise.all([getUsuario(), getCartoes(casa.id), getContas(casa.id), getMembros(casa.id)]);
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
          <PorTitular cartoes={ativos} membros={membros} contas={contas} contasPagamento={contasPagamento} usuarioId={usuario.id} />
        )}
      </Card>

      {inativos.length > 0 && (
        <Card titulo={`Inativos (${inativos.length})`}>
          <PorTitular cartoes={inativos} membros={membros} contas={contas} contasPagamento={contasPagamento} usuarioId={usuario.id} />
        </Card>
      )}
    </>
  );
}

type PropsLista = { cartoes: Cartao[]; membros: Membro[]; contas: Conta[]; contasPagamento: Conta[] };

/** Uma lista por titular; dentro do grupo basta o nome, porque o título já diz de quem é. */
function PorTitular({ usuarioId, ...props }: PropsLista & { usuarioId: string }) {
  return (
    <div className="flex flex-col gap-5">
      {agruparPorTitular(props.cartoes, props.membros, usuarioId).map((g) => (
        <BlocoGrupo key={g.chave} titulo={`${g.titulo} · ${g.itens.length}`} cor={g.cor}>
          <Lista {...props} cartoes={g.itens} />
        </BlocoGrupo>
      ))}
    </div>
  );
}

function Lista({ cartoes, membros, contas, contasPagamento }: PropsLista) {
  const nomeConta = new Map(contas.map((c) => [c.id, c.rotulo]));
  return (
    <ul className="divide-y divide-zinc-300 dark:divide-zinc-700">
      {cartoes.map((k) => {
        // A conta atual continua na lista mesmo se foi desativada, para não sumir na edição
        const opcoesConta = k.conta_pagamento_id && !contasPagamento.some((c) => c.id === k.conta_pagamento_id)
          ? [...contasPagamento, ...contas.filter((c) => c.id === k.conta_pagamento_id)]
          : contasPagamento;
        return (
          <li key={k.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex flex-col gap-1 text-sm">
              <span className="flex flex-wrap items-center gap-2 font-medium">
                {k.nome}
                {!k.ativo && <Etiqueta>Inativo</Etiqueta>}
              </span>
              <span className="text-zinc-500">
                Fecha dia {k.dia_fechamento} · vence dia {k.dia_vencimento}
                {k.instituicao && ` · ${k.instituicao}`}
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
