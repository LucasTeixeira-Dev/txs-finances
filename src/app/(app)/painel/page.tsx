import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ListaAvisos } from "@/components/avisos";
import { ColunasMeses, ListaMedidores } from "@/components/graficos";
import { Card, Carregando, Etiqueta, Linha, OQueE } from "@/components/ui";
import { opcoesConta, ROTULO_FATURA } from "@/lib/cadastros";
import { EXPLICACAO } from "@/lib/explicacoes";
import {
  getAvisos, getCartoes, getCasa, getContas, getFaturasMes, getGastosMes, getIndicadores, getPosicao, getPrimeirosPassos,
  getResumoMes, getResumoPeriodo, getSaldoDividas, getSaldoMetas, getUsoPorPessoa,
} from "@/lib/dados";
import { colunasPeriodo, medidoresCartoes, medidoresGastos } from "@/lib/graficos-dados";
import { brl, competenciaDe, dataBR, hojeISO, mesParam, num, pct, somarMeses } from "@/lib/format";
import { PASSOS, passoFeito, progresso } from "@/lib/primeiros-passos";
import { SeletorMes } from "../seletor-mes";
import { ocultarPrimeirosPassos } from "../primeiros-passos/actions";

export const metadata: Metadata = { title: "Início" };

export default function PaginaPainel({ searchParams }: PageProps<"/painel">) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Início</h1>
      <Suspense fallback={<Carregando texto="Calculando o mês…" />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/painel">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const hoje = hojeISO();
  const [resumo, indicadores, posicao, faturas, cartoes, gastos, uso, dividas, metas, passos,
    periodo, avisos, contas] =
    await Promise.all([
      getResumoMes(casa.id, competencia),
      getIndicadores(casa.id, competencia),
      getPosicao(casa.id),
      getFaturasMes(casa.id, competencia),
      getCartoes(casa.id),
      getGastosMes(casa.id, competencia),
      getUsoPorPessoa(casa.id, competencia),
      getSaldoDividas(casa.id),
      getSaldoMetas(casa.id),
      getPrimeirosPassos(casa.id),
      getResumoPeriodo(casa.id, somarMeses(competencia, -5), competencia),
      getAvisos(casa.id, hoje),
      getContas(casa.id),
    ]);

  const sobra = num(resumo?.sobra) ?? 0;
  const mes = mesParam(competencia);
  const faturaDo = new Map(faturas.map((f) => [f.cartao_id, f]));
  const cartoesDoMes = cartoes.filter((k) => k.ativo || faturaDo.has(k.id));
  const dividasAbertas = dividas.filter((d) => !d.quitada);
  const acoes = { hoje, contas: opcoesConta(contas) };
  const paraConfirmar = avisos.filter((a) => a.confirmacao && a.dias <= 0);
  const outrosAvisos = avisos.filter((a) => !paraConfirmar.includes(a));

  // RF05 · primeiros passos: some quando tudo está feito ou quando alguém escolhe "Não mostrar mais"
  const { feitos, total, proximo } = progresso(passos.contagens);
  const mostrarPassos = proximo !== null && !passos.ocultosEm;

  return (
    <>
      <SeletorMes caminho="/painel" competencia={competencia} />

      {/* Avisos: sempre de hoje, qualquer que seja o mês escolhido. Venceu ou vence hoje e dá para
          confirmar (conta a pagar ou parcela de dívida): "Para confirmar", no topo e completo. */}
      {paraConfirmar.length > 0 && (
        <Card titulo={`Para confirmar (${paraConfirmar.length})`}>
          <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Venceu ou vence hoje. Já pagou? Confirme. Não veio? Toque em Não confirmar.</p>
          <ListaAvisos avisos={paraConfirmar} acoes={acoes} />
        </Card>
      )}
      {outrosAvisos.length > 0 && (
        <Card titulo={`Avisos de vencimento (${outrosAvisos.length})`}>
          <ListaAvisos avisos={outrosAvisos.slice(0, 5)} acoes={acoes} />
          {outrosAvisos.length > 5 && (
            <Link href="/avisos" className="mt-2 inline-block text-sm text-emerald-700 underline dark:text-emerald-400">
              Ver todos os {outrosAvisos.length} avisos →
            </Link>
          )}
        </Card>
      )}

      {mostrarPassos && (
        <Card titulo={`Primeiros passos · ${feitos} de ${total}`}>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            Tudo é cadastrado por vocês. Pule o que não se aplica e volte quando quiser.
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {PASSOS.map((p, i) => {
              const ok = passoFeito(p.chave, passos.contagens);
              return (
                <li key={p.chave} className="flex items-center gap-2">
                  <span aria-hidden>{ok ? "✓" : "○"}</span>
                  {ok ? (
                    <span className="text-zinc-500 line-through">{p.rotulo}</span>
                  ) : (
                    <Link href={`/primeiros-passos?passo=${i + 1}`} className="text-emerald-700 underline dark:text-emerald-400">{p.rotulo}</Link>
                  )}
                  <span className="sr-only">{ok ? "(feito)" : "(pendente)"}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Link href={`/primeiros-passos?passo=${proximo}`}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800">
              Continuar de onde parei
            </Link>
            <form action={ocultarPrimeirosPassos.bind(null, true)}>
              <button type="submit" className="text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
                Não mostrar mais
              </button>
            </form>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Destaque rotulo="Disponível para gastar até o fim do mês" valor={brl(posicao?.disponivel_para_gastar)} ajuda={EXPLICACAO.disponivel} />
        <Destaque rotulo="Sobra do mês" valor={brl(resumo?.sobra)} negativo={sobra < 0} ajuda={EXPLICACAO.sobra} />
        <Destaque rotulo="Ainda falta sair neste mês" valor={brl(resumo?.falta_sair_mes)} ajuda={EXPLICACAO.faltaSair} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card titulo="Renda × saídas · últimos 6 meses">
          <ColunasMeses meses={colunasPeriodo(periodo)} />
        </Card>
        <Card titulo="Despesas por categoria · gasto × planejado">
          <ListaMedidores itens={medidoresGastos(gastos)} vazio="Nenhum gasto nem planejamento neste mês." />
          <Rodape href={`/planejamento?mes=${mes}`}>Ver planejamento</Rodape>
        </Card>

        <Card titulo="Cartões">
          {cartoesDoMes.length === 0 ? <Vazio>Nenhum cartão ativo.</Vazio> : (
            <ul className="flex flex-col gap-4 text-sm">
              {cartoesDoMes.map((k) => {
                const f = faturaDo.get(k.id);
                const usado = Math.max(0, Math.min(100, num(k.pct_usado) ?? 0));
                return (
                  <li key={k.id} className="flex flex-col gap-1">
                    <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        {k.rotulo}
                        {f && <Etiqueta>{ROTULO_FATURA[f.situacao]}</Etiqueta>}
                      </span>
                      {f ? (
                        <span className="tabular-nums">falta {brl(f.falta_pagar)} <span className="text-xs text-zinc-500">· vence {dataBR(f.data_vencimento)}</span></span>
                      ) : (
                        <span className="text-xs text-zinc-500">sem fatura neste mês</span>
                      )}
                    </span>
                    {k.limite !== null && (
                      <>
                        <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar"
                          aria-valuenow={usado} aria-valuemin={0} aria-valuemax={100} aria-label={`${k.rotulo}: ${pct(k.pct_usado)} do limite usado`}>
                          <div className={`h-full rounded-full ${usado >= 80 ? "bg-red-700" : "bg-emerald-700"}`} style={{ width: `${usado}%` }} />
                        </div>
                        <span className="text-xs text-zinc-500 tabular-nums">limite disponível {brl(k.disponivel)} · {pct(k.pct_usado)} usado</span>
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {uso.length > 0 && (
            <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">Quem usou · faturas do mês</p>
              <ListaMedidores itens={medidoresCartoes(uso)} vazio="Nenhuma compra nas faturas deste mês." />
            </div>
          )}
          <Rodape href={`/cartoes?mes=${mes}`}>Ver cartões</Rodape>
        </Card>

        <Card titulo="Dívidas">
          {dividasAbertas.length === 0 ? <Vazio>Nenhuma dívida em aberto.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {dividasAbertas.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {d.credor} <Etiqueta>{pct(d.pct_quitado)} quitado</Etiqueta>
                    {d.num_parcelas !== null && <Etiqueta>{d.parcelas_pagas} de {d.num_parcelas} parcelas</Etiqueta>}
                  </span>
                  <span className="shrink-0 tabular-nums">saldo {brl(d.saldo)}</span>
                </li>
              ))}
            </ul>
          )}
          <Rodape href="/dividas">Ver dívidas</Rodape>
        </Card>

        <Card titulo="Metas e reservas">
          {metas.length === 0 ? <Vazio>Nenhuma meta cadastrada.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {metas.map((m) => (
                <li key={m.id} className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {m.nome} <Etiqueta>{m.reserva_emergencia ? "Reserva" : "Meta"}{m.valor_alvo !== null ? ` · ${pct(m.pct)}` : ""}</Etiqueta>
                  </span>
                  <span className="shrink-0 tabular-nums">{brl(m.saldo)}</span>
                </li>
              ))}
            </ul>
          )}
          <Rodape href="/metas">Ver metas</Rodape>
        </Card>
      </div>

      {/* O resto do mês fica recolhido: quem quer o detalhe abre */}
      <details className="group">
        <summary className="inline-flex cursor-pointer list-none items-center rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-medium text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800 [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Ver detalhes do mês</span>
          <span className="hidden group-open:inline">Esconder detalhes do mês</span>
        </summary>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Card titulo="Resumo do mês · realizado">
            <Linha rotulo="Renda" valor={brl(resumo?.renda)} />
            <Linha rotulo="(−) Consumo (conta + cartão)" valor={brl(resumo?.consumo)} />
            <Linha rotulo="(−) Dívidas pagas" valor={brl(resumo?.dividas_pagas)} />
            <Linha rotulo="(−) Guardado em metas" valor={brl(resumo?.guardado_metas)} />
            <Linha rotulo="(−) Investido" valor={brl(resumo?.investido)} />
            <Linha rotulo="(−) Dinheiro livre" valor={brl(resumo?.dinheiro_livre)} />
            <Linha rotulo="= Sobra" valor={brl(resumo?.sobra)} destaque negativo={sobra < 0} />
          </Card>

          <Card titulo="Resumo do mês · planejado">
            <Linha rotulo="Renda" valor={brl(resumo?.renda_planejada)} />
            <Linha rotulo="(−) Consumo" valor={brl(resumo?.consumo_planejado)} />
            <Linha rotulo="(−) Dívidas" valor={brl(resumo?.dividas_planejadas)} />
            <Linha rotulo="(−) Metas" valor={brl(resumo?.metas_planejadas)} />
            <Linha rotulo="(−) Dinheiro livre" valor={brl(resumo?.livre_planejado)} />
            <Linha rotulo="= Sobra planejada" valor={brl(resumo?.sobra_planejada)} destaque negativo={(num(resumo?.sobra_planejada) ?? 0) < 0} />
          </Card>

          <Card titulo="Entradas do mês">
            <Linha rotulo="Renda fixa" valor={brl(resumo?.renda_fixa)} />
            <Linha rotulo="Renda variável" valor={brl(resumo?.renda_variavel)} />
            <Linha rotulo="Outras entradas (avulsas)" valor={brl(resumo?.renda_avulsa)} />
            <Linha rotulo="Fixas e avulsas ainda não recebidas" valor={brl(resumo?.entradas_pendentes)} />
          </Card>

          <Card titulo="Contas e faturas do mês">
            <Linha rotulo="Contas fixas e avulsas pendentes" valor={brl(resumo?.fixas_pendentes)} />
            <Linha
              rotulo={`Contas variáveis pendentes (${resumo?.contas_mensais_pendentes ?? 0}) · estimativa`}
              valor={brl(resumo?.contas_mensais_estimado)}
            />
            <Linha rotulo="Faturas do mês" valor={brl(resumo?.faturas_do_mes)} />
            <Linha rotulo="Faturas a pagar" valor={brl(resumo?.faturas_falta_pagar)} />
            <Rodape href={`/contas?mes=${mes}`}>Ver contas do mês</Rodape>
          </Card>

          <Card titulo="Indicadores">
            <Linha rotulo="Taxa de poupança" valor={pct(indicadores?.taxa_poupanca)} />
            <Linha rotulo="Taxa de amortização de dívidas" valor={pct(indicadores?.taxa_amortizacao)} />
            <Linha
              rotulo={`Comprometimento com crédito${indicadores?.alerta_credito ? " · acima de 30%" : ""}`}
              valor={pct(indicadores?.comprometimento_credito)}
              negativo={Boolean(indicadores?.alerta_credito)}
            />
            <Linha rotulo="Comprometimento com contas fixas" valor={pct(indicadores?.comprometimento_fixas)} />
            <Linha rotulo="Consumo essencial" valor={pct(indicadores?.pct_essencial)} />
            <Linha rotulo="Reserva de emergência (meses)" valor={num(indicadores?.reserva_meses)?.toLocaleString("pt-BR") ?? "—"} />
          </Card>

          <Card titulo="Posição atual">
            <Linha rotulo="Saldo em contas" valor={brl(posicao?.saldo_contas)} />
            <Linha rotulo="(−) Faturas em aberto" valor={brl(posicao?.faturas_em_aberto)} />
            <Linha rotulo="(−) Dívidas" valor={brl(posicao?.dividas)} />
            <Linha rotulo="= Patrimônio líquido" valor={brl(posicao?.patrimonio_liquido)} destaque negativo={(num(posicao?.patrimonio_liquido) ?? 0) < 0} />
          </Card>
        </div>
      </details>
    </>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-zinc-500">{children}</p>;
}

function Rodape({ href, children }: { href: string; children: ReactNode }) {
  return (
    <p className="mt-3 text-xs">
      <Link href={href} className="text-emerald-700 underline dark:text-emerald-400">{children} →</Link>
    </p>
  );
}

function Destaque({ rotulo, valor, negativo = false, ajuda }: { rotulo: string; valor: string; negativo?: boolean; ajuda?: string }) {
  return (
    <Card>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{rotulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${negativo ? "text-red-700 dark:text-red-400" : ""}`}>{valor}</p>
      {ajuda && <OQueE>{ajuda}</OQueE>}
    </Card>
  );
}
