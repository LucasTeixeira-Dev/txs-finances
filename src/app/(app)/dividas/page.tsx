import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoExcluir } from "@/components/formularios";
import { BotaoDesfazerNaoCobrada, FormularioPagamento } from "@/components/recorrencias";
import { ColunasDuplas } from "@/components/graficos";
import { Card, Carregando, Etiqueta, Expansivel, Linha } from "@/components/ui";
import { desfazerNaoCobrada } from "@/lib/acoes-confirmar";
import { opcoesConta, ROTULO_HISTORICO_DIVIDA, TIPOS_CREDOR } from "@/lib/cadastros";
import {
  getCasa, getContas, getDividas, getDividasNaoCobradas, getHistoricoDividas, getIndicadores, getResumoMeses, getSaldoDividas,
  type Divida, type HistoricoDivida, type SaldoDivida,
} from "@/lib/dados";
import { colunasResumo, ultimosMeses } from "@/lib/graficos-dados";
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
  const meses = ultimosMeses(mes);
  const [saldos, cadastros, historico, contas, naoCobradas, resumos, indicadores] = await Promise.all([
    getSaldoDividas(casa.id), getDividas(casa.id), getHistoricoDividas(casa.id), getContas(casa.id), getDividasNaoCobradas(casa.id, mes),
    getResumoMeses(casa.id, meses), getIndicadores(casa.id, mes),
  ]);
  const hoje = hojeISO();
  const ctx: Ctx = { hoje, mes, naoCobradas, contas: opcoesConta(contas), cadastro: new Map(cadastros.map((d) => [d.id, d])), historico };
  const abertas = saldos.filter((d) => !d.quitada);
  const quitadas = saldos.filter((d) => d.quitada);
  const resumo = resumos.at(-1) ?? null;
  const faltaNoMes = Math.max(0, (num(resumo?.dividas_planejadas) ?? 0) - (num(resumo?.dividas_pagas) ?? 0));
  // Pago neste mês, por dívida (pela data do pagamento)
  const pagoNoMes = new Map<string, number>();
  for (const h of historico) {
    if (h.origem === "lancamento" && h.data.slice(0, 7) === mes.slice(0, 7)) {
      pagoNoMes.set(h.divida_id, (pagoNoMes.get(h.divida_id) ?? 0) + (num(h.valor) ?? 0));
    }
  }
  const saldoTotal = abertas.reduce((t, d) => t + (num(d.saldo) ?? 0), 0);

  return (
    <>
      <JanelaCadastro rotulo="Nova dívida">
        <FormularioDivida hoje={hoje} />
      </JanelaCadastro>

      <div className="grid gap-4 md:grid-cols-2">
        <Card titulo="Planejado × pago · 6 meses">
          <ColunasDuplas
            meses={colunasResumo(meses, resumos, (r) => [r.dividas_planejadas, r.dividas_pagas])}
            series={["Planejado", "Pago"]}
            vazio="Ainda não há pagamentos nem planejamento de dívidas nestes meses."
          />
        </Card>
        <Card titulo={`Dívidas em ${nomeMes(mes)}`}>
          <Linha rotulo="Planejado no mês" valor={brl(resumo?.dividas_planejadas)} />
          <Linha rotulo="Pago no mês" valor={brl(resumo?.dividas_pagas)} />
          <Linha rotulo="Falta pagar no mês" valor={brl(faltaNoMes)} destaque />
          {abertas.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
              {abertas.map((d) => <ParcelaDoMes key={d.id} d={d} pago={pagoNoMes.get(d.id) ?? 0} naoCobrada={naoCobradas.has(d.id)} />)}
            </ul>
          )}
          <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <Linha rotulo="Saldo de todas em aberto" valor={brl(saldoTotal)} />
            <Linha rotulo="Taxa de amortização" valor={pct(indicadores?.taxa_amortizacao)} />
            <Linha
              rotulo={`Comprometimento com crédito${indicadores?.alerta_credito ? " · acima de 30%" : ""}`}
              valor={pct(indicadores?.comprometimento_credito)}
              negativo={Boolean(indicadores?.alerta_credito)}
            />
          </div>
        </Card>
      </div>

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

/** Uma linha por dívida em aberto no detalhe do mês: quanto foi pago neste mês e a situação da parcela. */
function ParcelaDoMes({ d, pago, naoCobrada }: { d: SaldoDivida; pago: number; naoCobrada: boolean }) {
  const parcela = d.num_parcelas !== null ? num(d.parcela_combinada) : null;
  const situacao = naoCobrada ? "Não cobrada"
    : parcela !== null ? (pago >= parcela ? "Paga" : pago > 0 ? "Paga em parte" : "Pendente")
    : pago > 0 ? "Pagou no mês" : null;
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <span className="flex flex-wrap items-center gap-2">
        {d.credor}
        {situacao && <Etiqueta>{situacao}</Etiqueta>}
      </span>
      <span className="tabular-nums">
        {parcela !== null ? <>{brl(pago)} <span className="text-xs text-zinc-500">de {brl(parcela)}</span></> : brl(pago)}
      </span>
    </li>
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
