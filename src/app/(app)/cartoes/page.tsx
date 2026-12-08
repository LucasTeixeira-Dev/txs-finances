import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoExcluir, FormularioValor } from "@/components/formularios";
import { FormularioPagamento } from "@/components/recorrencias";
import { Card, Carregando, Etiqueta, Expansivel, Linha, BlocoGrupo } from "@/components/ui";
import { agruparPorTitular, opcoesCategoria, opcoesConta, ROTULO_FATURA } from "@/lib/cadastros";
import {
  getCartoes, getCasa, getCategorias, getCompras, getContas, getFaturasMes, getMembros, getParcelasMes, getUsoPorPessoa,
  getUsuario, type Cartao, type Compra, type Fatura, type Parcela,
} from "@/lib/dados";
import { brl, competenciaDe, dataBR, dataSugerida, hojeISO, nomeMes, num, pct, valorParaCampo } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";
import { excluirCompra, informarValorFatura, pagarFatura } from "./actions";
import { FormularioCompra, type OpcoesCompra } from "./formulario";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Cartões" };

export default function PaginaCartoes({ searchParams }: PageProps<"/cartoes">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Cartões</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/cartoes">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [usuario, cartoes, faturas, parcelas, uso, categorias, contas, membros] = await Promise.all([
    getUsuario(), getCartoes(casa.id), getFaturasMes(casa.id, competencia), getParcelasMes(casa.id, competencia),
    getUsoPorPessoa(casa.id, competencia), getCategorias(casa.id), getContas(casa.id), getMembros(casa.id),
  ]);
  const compras = await getCompras(casa.id, [...new Set(parcelas.map((p) => p.compra_id))]);
  const hoje = hojeISO();
  const opcoes: OpcoesCompra = {
    cartoes: cartoes.filter((k) => k.ativo).map((k) => ({ valor: k.id, rotulo: k.rotulo, fechamento: k.dia_fechamento, vencimento: k.dia_vencimento })),
    categorias: opcoesCategoria(categorias, "despesa"),
    membros: membros.map((m) => ({ valor: m.usuario_id, rotulo: m.nome })),
  };
  const ctx: Ctx = { opcoes, contasPote: opcoesConta(contas), usuarioId: usuario.id, hoje, competencia, compraPorId: new Map(compras.map((c) => [c.id, c])) };
  // Cartões ativos e também os inativos que ainda têm fatura neste mês
  const visiveis = cartoes.filter((k) => k.ativo || faturas.some((f) => f.cartao_id === k.id));

  return (
    <>
      <SeletorMes caminho="/cartoes" competencia={competencia} />

      <JanelaCadastro rotulo="Nova compra" titulo="Nova compra no cartão">
        <FormularioCompra opcoes={opcoes} usuarioId={usuario.id} hoje={hoje} />
      </JanelaCadastro>
      <p className="-mt-3 text-sm text-zinc-500">Faturas que vencem em {nomeMes(competencia)}. O cartão entra no mês de vencimento da fatura.</p>


      {visiveis.length === 0 && (
        <Card><p className="text-sm text-zinc-500">Nenhum cartão cadastrado. Cadastre em Configurações › Cartões.</p></Card>
      )}

      {agruparPorTitular(visiveis, membros, usuario.id).map((g) => (
        <BlocoGrupo key={g.chave} titulo={g.titulo} cor={g.cor}>
          {g.itens.map((k) => (
            <CartaoDoMes
              key={k.id}
              cartao={k}
              fatura={faturas.find((f) => f.cartao_id === k.id)}
              parcelas={parcelas.filter((p) => p.cartao_id === k.id)}
              ctx={ctx}
            />
          ))}
        </BlocoGrupo>
      ))}

      {uso.length > 0 && (
        <Card titulo="Uso dos cartões por pessoa no mês">
          <ul className="flex flex-col gap-1 text-sm">
            {uso.map((u) => (
              <li key={`${u.cartao_id}-${u.responsavel_id}`} className="flex items-center justify-between gap-4">
                <span className="flex items-center gap-2">
                  <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: u.cor }} />
                  {u.nome} · {u.cartao} <span className="text-zinc-500">({u.compras} {u.compras === 1 ? "compra" : "compras"})</span>
                </span>
                <span className="tabular-nums">{brl(u.valor)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">Só informativo: o pote continua único.</p>
        </Card>
      )}
    </>
  );
}

type Ctx = {
  opcoes: OpcoesCompra;
  contasPote: { valor: string; rotulo: string }[];
  usuarioId: string;
  hoje: string;
  competencia: string;
  compraPorId: Map<string, Compra>;
};

function CartaoDoMes({ cartao: k, fatura: f, parcelas, ctx }: { cartao: Cartao; fatura?: Fatura; parcelas: Parcela[]; ctx: Ctx }) {
  const falta = num(f?.falta_pagar) ?? 0;
  const diferenca = num(f?.diferenca_nao_lancada);
  return (
    <Card titulo={`${k.nome}${k.ativo ? "" : " (inativo)"}`}>
      {k.limite !== null && (
        <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
          Limite {brl(k.limite)} · usado {brl(k.usado)} ({pct(k.pct_usado)}) · disponível <strong>{brl(k.disponivel)}</strong>
        </p>
      )}

      {!f ? (
        <p className="text-sm text-zinc-500">Sem fatura vencendo neste mês.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">Fatura de {nomeMes(f.competencia)}</span>
            <Etiqueta>{ROTULO_FATURA[f.situacao]}</Etiqueta>
            <span className="text-zinc-500">fecha {dataBR(f.data_fechamento)} · vence {dataBR(f.data_vencimento)}</span>
          </div>
          <div>
            <Linha rotulo="Previsto (compras lançadas)" valor={brl(f.previsto)} />
            {f.valor_informado !== null && <Linha rotulo="Valor informado pelo banco" valor={brl(f.valor_informado)} />}
            {diferenca !== null && diferenca !== 0 && (
              <Linha rotulo={diferenca > 0 ? "Compras ainda não lançadas" : "Lançado a mais que o banco"} valor={brl(Math.abs(diferenca))} />
            )}
            <Linha rotulo="Pago" valor={brl(f.pago)} />
            {(num(f.pago_a_maior) ?? 0) > 0 && <Linha rotulo="Pago a maior" valor={brl(f.pago_a_maior)} />}
            <Linha rotulo="Falta pagar" valor={brl(f.falta_pagar)} destaque />
            {f.valor_informado !== null && (
              <p className="mt-2 text-xs text-zinc-500">
                Valor informado pelo banco: o total que aparece no app do banco. Enquanto estiver preenchido, ele vale no lugar do previsto.
              </p>
            )}
            {(num(f.pago_a_maior) ?? 0) > 0 && (
              <p className="mt-2 text-xs text-zinc-500">
                Pago a maior: vocês pagaram mais do que o valor da fatura. O banco costuma descontar a diferença na fatura seguinte.
              </p>
            )}
          </div>
          <div className="flex flex-col items-start gap-2">
            {falta > 0 && (
              <Expansivel rotulo="Pagar fatura" destaque>
                <FormularioPagamento
                  acao={pagarFatura.bind(null, f.id, `Fatura ${k.rotulo} ${nomeMes(f.competencia)}`)}
                  tipo="despesa"
                  forma="conta"
                  descricao={`Fatura ${k.rotulo} ${nomeMes(f.competencia)}`}
                  valorPadrao={valorParaCampo(falta)}
                  dataPadrao={dataSugerida(ctx.competencia, f.data_vencimento, ctx.hoje)}
                  contaPadrao={k.conta_pagamento_id}
                  contas={ctx.contasPote}
                  dica="Pagar a fatura não é despesa: as compras já contaram como consumo. É só dinheiro saindo da conta."
                />
              </Expansivel>
            )}
            <Expansivel rotulo="Informar valor do banco">
              <FormularioValor
                acao={informarValorFatura.bind(null, f.id)}
                rotulo="Valor que aparece no app do banco (R$)"
                valorAtual={valorParaCampo(f.valor_informado)}
                dica="Opcional. Quando preenchido, vale no lugar do previsto. Deixe vazio para usar o previsto."
              />
            </Expansivel>
          </div>
        </div>
      )}

      {/* As compras ficam num pop-up: o card mostra só o resumo da fatura */}
      {parcelas.length > 0 && (
        <div className="mt-3">
          <JanelaCadastro
            variante="lista"
            rotulo={`Ver compras (${parcelas.length})`}
            titulo={`${k.nome} · compras da fatura de ${nomeMes(ctx.competencia)}`}
            descricao={<>Previsto: <strong className="tabular-nums">{brl(f?.previsto)}</strong> em {parcelas.length} {parcelas.length === 1 ? "compra" : "compras"}.</>}
          >
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {parcelas.map((p) => <ItemParcela key={p.id} p={p} ctx={ctx} />)}
            </ul>
          </JanelaCadastro>
        </div>
      )}
    </Card>
  );
}

function ItemParcela({ p, ctx }: { p: Parcela; ctx: Ctx }) {
  const compra = ctx.compraPorId.get(p.compra_id);
  const negativo = (num(p.valor) ?? 0) < 0;
  return (
    <li className="flex flex-col gap-2 py-3">
      <div className="flex items-start justify-between gap-4 text-sm">
        <span className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2 font-medium">
            {p.descricao}
            {/* x/N na cor de quem usou (RF13), sempre com o nome escrito */}
            <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs" style={{ borderColor: p.cor_responsavel, color: p.cor_responsavel }}>
              <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: p.cor_responsavel }} />
              {p.parcela_texto} · {p.responsavel}
            </span>
            {negativo && <Etiqueta>Estorno</Etiqueta>}
          </span>
          <span className="text-zinc-500">
            {dataBR(p.data_compra)} · {p.categoria}
            {p.num_parcelas > 1 && ` · total ${brl(p.valor_total)} · ${p.parcelas_restantes_depois === 1 ? "falta 1" : `faltam ${p.parcelas_restantes_depois}`} depois desta`}
          </span>
        </span>
        {/* estorno: crédito na fatura, com o mesmo "−" das outras telas */}
        <span className={`shrink-0 font-semibold tabular-nums ${negativo ? "text-emerald-700 dark:text-emerald-400" : ""}`}>
          {negativo ? `− ${brl(Math.abs(num(p.valor) ?? 0))}` : brl(p.valor)}
        </span>
      </div>
      {compra && (
        <div className="flex flex-col items-start gap-2">
          <Expansivel rotulo="Editar compra">
            <FormularioCompra compra={compra} opcoes={ctx.opcoes} usuarioId={ctx.usuarioId} hoje={ctx.hoje} />
          </Expansivel>
          <BotaoExcluir
            acao={excluirCompra.bind(null, compra.id)}
            confirmacao={`Excluir a compra "${p.descricao}" e todas as ${p.num_parcelas} parcelas?`}
            rotulo="Excluir compra"
          />
        </div>
      )}
    </li>
  );
}
