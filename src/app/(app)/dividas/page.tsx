import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoExcluir } from "@/components/formularios";
import { BotaoDesfazerNaoCobrada, FormularioPagamento } from "@/components/recorrencias";
import { Card, Carregando, Etiqueta, Expansivel } from "@/components/ui";
import { desfazerNaoCobrada } from "@/lib/acoes-confirmar";
import { opcoesConta, ROTULO_HISTORICO_DIVIDA, TIPOS_CREDOR } from "@/lib/cadastros";
import {
  getCasa, getContas, getDividas, getDividasNaoCobradas, getHistoricoDividas, getSaldoDividas,
  type Divida, type HistoricoDivida, type SaldoDivida,
} from "@/lib/dados";
import { brl, dataBR, hojeISO, mesAtual, nomeMes, num, pct, valorParaCampo } from "@/lib/format";
import { excluirDivida, excluirMovimento, pagarDivida } from "./actions";
import { FormularioDivida } from "./formulario";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Dívidas" };

export default function PaginaDividas() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Dívidas</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const casa = await getCasa();
  const mes = mesAtual();
  const [saldos, cadastros, historico, contas, naoCobradas] = await Promise.all([
    getSaldoDividas(casa.id), getDividas(casa.id), getHistoricoDividas(casa.id), getContas(casa.id), getDividasNaoCobradas(casa.id, mes),
  ]);
  const hoje = hojeISO();
  const ctx: Ctx = { hoje, mes, naoCobradas, contas: opcoesConta(contas), cadastro: new Map(cadastros.map((d) => [d.id, d])), historico };
  const abertas = saldos.filter((d) => !d.quitada);
  const quitadas = saldos.filter((d) => d.quitada);

  return (
    <>

      <JanelaCadastro rotulo="Nova dívida">
        <FormularioDivida hoje={hoje} />
      </JanelaCadastro>
      <Card titulo={`Em aberto (${abertas.length})`}>
        {abertas.length === 0 ? <p className="text-sm text-zinc-500">Nenhuma dívida em aberto. 🎉</p> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{abertas.map((d) => <ItemDivida key={d.id} d={d} ctx={ctx} />)}</ul>
        )}
      </Card>


      {quitadas.length > 0 && (
        <Card titulo={`Quitadas (${quitadas.length})`}>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">{quitadas.map((d) => <ItemDivida key={d.id} d={d} ctx={ctx} />)}</ul>
        </Card>
      )}
    </>
  );
}

type Ctx = {
  hoje: string; mes: string; naoCobradas: Set<string>;
  contas: { valor: string; rotulo: string }[]; cadastro: Map<string, Divida>; historico: HistoricoDivida[];
};

function ItemDivida({ d, ctx }: { d: SaldoDivida; ctx: Ctx }) {
  const cadastro = ctx.cadastro.get(d.id);
  const historico = ctx.historico.filter((h) => h.divida_id === d.id);
  const parcela = num(d.parcela_combinada);
  const proxima = num(d.proxima_parcela);
  const economia = num(d.economia);
  const parcelada = d.num_parcelas !== null && parcela !== null;
  const naoCobrada = ctx.naoCobradas.has(d.id);
  const tipo = TIPOS_CREDOR.find((t) => t.valor === d.tipo_credor)?.rotulo;
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-col gap-1 text-sm">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {d.credor}
          {tipo && <Etiqueta>{tipo}</Etiqueta>}
          {d.quitada && <Etiqueta>Quitada</Etiqueta>}
          {d.prioridade !== null && !d.quitada && <Etiqueta>Prioridade {d.prioridade}</Etiqueta>}
        </span>
        {d.descricao && <span className="text-zinc-500">{d.descricao}</span>}
        <span>
          Saldo <strong className="tabular-nums">{brl(d.saldo)}</strong>
          <span className="text-zinc-500">
            {" "}· {d.valor_acordo !== null ? <>acordo {brl(d.valor_acordo)} (original {brl(d.valor_original)})</> : <>original {brl(d.valor_original)}</>}
            {(num(d.acrescimos) ?? 0) > 0 && ` + ${brl(d.acrescimos)} de acréscimos`} · {pct(d.pct_quitado)} quitado
          </span>
        </span>
        {parcelada ? (
          <span className="text-zinc-600 dark:text-zinc-400">
            Parcela {brl(parcela)} · <strong>{d.parcelas_pagas} de {d.num_parcelas} pagas</strong>
            {!d.quitada && <> · faltam {d.parcelas_faltam}</>}
            {!d.quitada && d.dia_vencimento && <> · vence dia {d.dia_vencimento}</>}
          </span>
        ) : !d.quitada && (
          <span className="text-zinc-600 dark:text-zinc-400">
            Sem parcelas: cada pagamento abate o saldo{d.dia_vencimento ? ` · vence dia ${d.dia_vencimento}` : ""}
          </span>
        )}
        {economia !== null && (
          <span className="text-emerald-700 dark:text-emerald-400">
            Economizaram {brl(economia)} no acordo (era {brl(d.valor_original)})
          </span>
        )}
        {naoCobrada && !d.quitada && (
          <span className="text-xs text-zinc-500">A parcela de {nomeMes(ctx.mes).toLowerCase()} foi marcada como não cobrada: fora do planejado e do disponível do mês.</span>
        )}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {naoCobrada && !d.quitada && (
          <BotaoDesfazerNaoCobrada acao={desfazerNaoCobrada.bind(null, "divida", d.id, ctx.mes)} />
        )}
        {!d.quitada && (
          <Expansivel rotulo="Pagar" destaque>
            <FormularioPagamento
              acao={pagarDivida.bind(null, d.id, `Pagamento ${d.credor}`)}
              tipo="despesa"
              forma="conta"
              descricao={`Pagamento ${d.credor}`}
              valorPadrao={proxima !== null ? valorParaCampo(proxima) : ""}
              dataPadrao={ctx.hoje}
              contaPadrao={null}
              contas={ctx.contas}
              rotuloValor={parcelada ? `Parcela ${(d.parcelas_pagas ?? 0) + 1} de ${d.num_parcelas} (R$)` : "Quanto pagou (R$)"}
              comprovante
              dica="Pagar dívida não é despesa: abate o saldo da dívida. O dinheiro sai da conta escolhida."
            />
          </Expansivel>
        )}
        {historico.length > 0 && (
          <Expansivel rotulo={`Histórico (${historico.length})`}>
            <ul className="flex flex-col gap-3 text-sm">
              {historico.map((h) => (
                <li key={`${h.origem}-${h.id}`} className="flex flex-col gap-1">
                  <span className="flex items-start justify-between gap-4">
                    <span>
                      {dataBR(h.data)} · {ROTULO_HISTORICO_DIVIDA[h.tipo]}
                      {h.observacao && <span className="text-zinc-500"> · {h.observacao}</span>}
                    </span>
                    <span className="shrink-0 tabular-nums">{h.tipo === "juros" || h.tipo === "acrescimo" ? "+ " : "− "}{brl(h.valor)}</span>
                  </span>
                  {h.origem === "movimento"
                    ? <BotaoExcluir acao={excluirMovimento.bind(null, h.id)} confirmacao="Excluir este registro? O saldo será recalculado." />
                    : <span className="text-xs text-zinc-500">Pagamento: para excluir, use a aba Lançamentos.</span>}
                </li>
              ))}
            </ul>
          </Expansivel>
        )}
        {cadastro && (
          <Expansivel rotulo="Editar">
            <FormularioDivida divida={cadastro} hoje={ctx.hoje} />
          </Expansivel>
        )}
        <BotaoExcluir acao={excluirDivida.bind(null, d.id)} confirmacao={`Excluir a dívida "${d.credor}"?`} />
      </div>
    </li>
  );
}
