import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoExcluir } from "@/components/formularios";
import { FormularioPagamento } from "@/components/recorrencias";
import { Card, Carregando, Etiqueta, Expansivel, Mensagem } from "@/components/ui";
import { opcoesConta, ROTULO_HISTORICO_DIVIDA, TIPOS_CREDOR } from "@/lib/cadastros";
import { getCasa, getContas, getDividas, getHistoricoDividas, getSaldoDividas, type Divida, type HistoricoDivida, type SaldoDivida } from "@/lib/dados";
import { brl, dataBR, hojeISO, num, pct, valorParaCampo } from "@/lib/format";
import { excluirDivida, excluirMovimento, pagarDivida, registrarMovimento } from "./actions";
import { FormularioDivida, FormularioMovimento } from "./formulario";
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
  const [saldos, cadastros, historico, contas] = await Promise.all([
    getSaldoDividas(casa.id), getDividas(casa.id), getHistoricoDividas(casa.id), getContas(casa.id),
  ]);
  const hoje = hojeISO();
  const ctx: Ctx = { hoje, contas: opcoesConta(contas), cadastro: new Map(cadastros.map((d) => [d.id, d])), historico };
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

type Ctx = { hoje: string; contas: { valor: string; rotulo: string }[]; cadastro: Map<string, Divida>; historico: HistoricoDivida[] };

function ItemDivida({ d, ctx }: { d: SaldoDivida; ctx: Ctx }) {
  const cadastro = ctx.cadastro.get(d.id);
  const historico = ctx.historico.filter((h) => h.divida_id === d.id);
  const saldo = num(d.saldo) ?? 0;
  const parcela = num(d.parcela_combinada);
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
          <span className="text-zinc-500"> · original {brl(d.valor_original)}{(num(d.acrescimos) ?? 0) > 0 && ` + ${brl(d.acrescimos)} de juros/acréscimos`} · {pct(d.pct_quitado)} quitado</span>
        </span>
        {!d.quitada && (
          <span className="text-zinc-600 dark:text-zinc-400">
            {num(d.taxa_juros_mensal) !== null && <>Juros {pct(d.taxa_juros_mensal)} a.m. (≈ {brl(d.juros_mes_estimado)} neste mês) · </>}
            {parcela !== null ? <>Parcela {brl(parcela)}</> : "Sem parcela combinada"}
            {d.meses_sem_juros !== null && <> · {d.meses_sem_juros} {d.meses_sem_juros === 1 ? "mês" : "meses"} sem juros</>}
            {d.meses_com_juros !== null && num(d.taxa_juros_mensal) && <> · {d.meses_com_juros} com juros</>}
          </span>
        )}
      </div>
      {d.alerta_parcela_nao_cobre_juros && (
        <Mensagem tipo="erro">Atenção: a parcela não cobre os juros do mês. Assim a dívida nunca acaba. Aumente a parcela ou renegocie.</Mensagem>
      )}
      <div className="flex flex-wrap items-start gap-2">
        {!d.quitada && (
          <Expansivel rotulo="Pagar" destaque>
            <FormularioPagamento
              acao={pagarDivida.bind(null, d.id, `Pagamento ${d.credor}`)}
              tipo="despesa"
              forma="conta"
              descricao={`Pagamento ${d.credor}`}
              valorPadrao={parcela !== null ? valorParaCampo(Math.min(parcela, saldo)) : ""}
              dataPadrao={ctx.hoje}
              contaPadrao={null}
              contas={ctx.contas}
              dica="Pagar dívida não é despesa: abate o saldo da dívida. O dinheiro sai da conta escolhida."
            />
          </Expansivel>
        )}
        <Expansivel rotulo="Juros, acréscimo ou desconto">
          <FormularioMovimento acao={registrarMovimento.bind(null, d.id)} hoje={ctx.hoje} />
        </Expansivel>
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
