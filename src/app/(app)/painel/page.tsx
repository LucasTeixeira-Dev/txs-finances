import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Card, Carregando, Etiqueta, Linha } from "@/components/ui";
import { ROTULO_FATURA, ROTULO_ORCAMENTO, ROTULO_SITUACAO } from "@/lib/cadastros";
import {
  getCartoes, getCasa, getCategorias, getContas, getFaturasMes, getGastosMes, getIndicadores, getMembros, getPosicao,
  getRecorrenciasMes, getResumoMes, getSaldoDividas, getSaldoMetas, getUsoPorPessoa,
} from "@/lib/dados";
import { brl, competenciaDe, dataBR, mesParam, num, pct } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";

export const metadata: Metadata = { title: "Painel" };

export default function PaginaPainel({ searchParams }: PageProps<"/painel">) {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Painel</h1>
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
  const [resumo, indicadores, posicao, recorrencias, faturas, cartoes, gastos, uso, dividas, metas, membros, contas, categorias] =
    await Promise.all([
      getResumoMes(casa.id, competencia),
      getIndicadores(casa.id, competencia),
      getPosicao(casa.id),
      getRecorrenciasMes(casa.id, competencia),
      getFaturasMes(casa.id, competencia),
      getCartoes(casa.id),
      getGastosMes(casa.id, competencia),
      getUsoPorPessoa(casa.id, competencia),
      getSaldoDividas(casa.id),
      getSaldoMetas(casa.id),
      getMembros(casa.id),
      getContas(casa.id),
      getCategorias(casa.id),
    ]);

  const sobra = num(resumo?.sobra) ?? 0;
  const mes = mesParam(competencia);
  const aVencer = recorrencias.filter((r) => r.situacao === "pendente" || r.situacao === "atrasada");
  const comLimite = cartoes.filter((k) => k.ativo && k.limite !== null);
  const dividasAbertas = dividas.filter((d) => !d.quitada);

  // RF05 · primeiros passos: cada um pode ser pulado e retomado depois
  const passos = [
    { feito: membros.length >= 2, rotulo: "Adicionar a outra pessoa", href: "/configuracoes" },
    { feito: contas.length > 0, rotulo: "Contas com saldo inicial", href: "/configuracoes/contas" },
    { feito: cartoes.length > 0, rotulo: "Cartões", href: "/configuracoes/cartoes" },
    { feito: categorias.length > 0, rotulo: "Categorias", href: "/configuracoes/categorias" },
    { feito: recorrencias.some((r) => r.tipo === "despesa"), rotulo: "Contas fixas e mensais", href: "/contas" },
    { feito: recorrencias.some((r) => r.tipo === "receita"), rotulo: "Entradas mensais (salários)", href: "/entrada-mensal" },
    { feito: dividas.length > 0, rotulo: "Dívidas (se houver)", href: "/dividas" },
    { feito: metas.length > 0, rotulo: "Metas e reserva de emergência", href: "/metas" },
  ];
  const faltam = passos.filter((p) => !p.feito);

  return (
    <>
      <SeletorMes caminho="/painel" competencia={competencia} />

      {faltam.length > 0 && (
        <Card titulo={`Primeiros passos · ${passos.length - faltam.length} de ${passos.length}`}>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            Tudo é cadastrado por vocês. Pule o que não se aplica e volte quando quiser.{" "}
            <Link href="/como-usar" className="text-emerald-700 underline dark:text-emerald-400">Ver o passo a passo completo →</Link>
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {passos.map((p) => (
              <li key={p.rotulo} className="flex items-center gap-2">
                <span aria-hidden>{p.feito ? "✓" : "○"}</span>
                {p.feito ? (
                  <span className="text-zinc-500 line-through">{p.rotulo}</span>
                ) : (
                  <Link href={p.href} className="text-emerald-700 underline dark:text-emerald-400">{p.rotulo}</Link>
                )}
                <span className="sr-only">{p.feito ? "(feito)" : "(pendente)"}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Destaque rotulo="Disponível para gastar até o fim do mês" valor={brl(posicao?.disponivel_para_gastar)} />
        <Destaque rotulo="Sobra do mês" valor={brl(resumo?.sobra)} negativo={sobra < 0} />
        <Destaque rotulo="Ainda falta sair neste mês" valor={brl(resumo?.falta_sair_mes)} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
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
          <Linha rotulo="Renda avulsa" valor={brl(resumo?.renda_avulsa)} />
          <Linha rotulo="Rendas fixas ainda não recebidas" valor={brl(resumo?.entradas_pendentes)} />
        </Card>

        <Card titulo="Contas e cartões do mês">
          <Linha rotulo="Contas fixas pendentes" valor={brl(resumo?.fixas_pendentes)} />
          <Linha
            rotulo={`Contas mensais pendentes (${resumo?.contas_mensais_pendentes ?? 0}) · estimativa`}
            valor={brl(resumo?.contas_mensais_estimado)}
          />
          <Linha rotulo="Faturas do mês" valor={brl(resumo?.faturas_do_mes)} />
          <Linha rotulo="Faturas a pagar" valor={brl(resumo?.faturas_falta_pagar)} />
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

      <div className="grid gap-4 md:grid-cols-2">
        <Card titulo={`A vencer no mês (${aVencer.length})`}>
          {aVencer.length === 0 ? <Vazio>Nada pendente neste mês.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {aVencer.map((r) => (
                <li key={r.recorrencia_id} className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {r.descricao}
                    <Etiqueta>{ROTULO_SITUACAO[r.situacao]}</Etiqueta>
                    <span className="text-xs text-zinc-500">{r.tipo === "receita" ? "entra" : "vence"} {dataBR(r.vencimento)}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">{r.tipo === "receita" ? "+ " : ""}{brl(r.valor_referencia)}</span>
                </li>
              ))}
            </ul>
          )}
          <Rodape href={`/contas?mes=${mes}`}>Ver contas do mês</Rodape>
        </Card>

        <Card titulo="Faturas do mês">
          {faturas.length === 0 ? <Vazio>Nenhuma fatura vence neste mês.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {faturas.map((f) => (
                <li key={f.id} className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {f.cartao} <Etiqueta>{ROTULO_FATURA[f.situacao]}</Etiqueta>
                    <span className="text-xs text-zinc-500">vence {dataBR(f.data_vencimento)}</span>
                  </span>
                  <span className="shrink-0 tabular-nums">falta {brl(f.falta_pagar)}</span>
                </li>
              ))}
            </ul>
          )}
          <Rodape href={`/cartoes?mes=${mes}`}>Ver cartões</Rodape>
        </Card>

        <Card titulo="Limite dos cartões">
          {comLimite.length === 0 ? <Vazio>Nenhum cartão com limite informado.</Vazio> : (
            <ul className="flex flex-col gap-3 text-sm">
              {comLimite.map((k) => {
                const usado = Math.max(0, Math.min(100, num(k.pct_usado) ?? 0));
                return (
                  <li key={k.id} className="flex flex-col gap-1">
                    <span className="flex justify-between gap-3">
                      <span>{k.nome}</span>
                      <span className="tabular-nums">disponível {brl(k.disponivel)} · {pct(k.pct_usado)} usado</span>
                    </span>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar"
                      aria-valuenow={usado} aria-valuemin={0} aria-valuemax={100} aria-label={`${k.nome}: ${pct(k.pct_usado)} do limite usado`}>
                      <div className={`h-full rounded-full ${usado >= 80 ? "bg-red-700" : "bg-emerald-700"}`} style={{ width: `${usado}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card titulo="Uso dos cartões por pessoa">
          {uso.length === 0 ? <Vazio>Nenhuma compra nas faturas deste mês.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {uso.map((u) => (
                <li key={`${u.cartao_id}-${u.responsavel_id}`} className="flex items-center justify-between gap-3">
                  <span className="flex items-center gap-2">
                    <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: u.cor }} />
                    {u.nome} · {u.cartao}
                  </span>
                  <span className="tabular-nums">{brl(u.valor)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card titulo="Gastos por categoria">
          {gastos.length === 0 ? <Vazio>Nenhum gasto nem planejamento neste mês.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {gastos.map((g) => (
                <li key={g.categoria_id} className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {g.categoria}
                    <Etiqueta>{ROTULO_ORCAMENTO[g.situacao]}{num(g.pct) !== null && g.situacao !== "vazio" ? ` · ${pct(g.pct)}` : ""}</Etiqueta>
                  </span>
                  <span className="shrink-0 tabular-nums">{brl(g.total)} <span className="text-zinc-500">de {brl(g.planejado)}</span></span>
                </li>
              ))}
            </ul>
          )}
          <Rodape href={`/gastos-mensais?mes=${mes}`}>Ver gastos mensais</Rodape>
        </Card>

        <Card titulo="Dívidas e metas">
          {dividasAbertas.length === 0 && metas.length === 0 ? <Vazio>Nenhuma dívida em aberto nem meta cadastrada.</Vazio> : (
            <ul className="flex flex-col gap-2 text-sm">
              {dividasAbertas.map((d) => (
                <li key={d.id} className="flex items-start justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2">
                    {d.credor} <Etiqueta>Dívida · {pct(d.pct_quitado)} quitado</Etiqueta>
                    {d.alerta_parcela_nao_cobre_juros && <Etiqueta>Parcela não cobre os juros</Etiqueta>}
                  </span>
                  <span className="shrink-0 tabular-nums">saldo {brl(d.saldo)}</span>
                </li>
              ))}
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
        </Card>
      </div>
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

function Destaque({ rotulo, valor, negativo = false }: { rotulo: string; valor: string; negativo?: boolean }) {
  return (
    <Card>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{rotulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${negativo ? "text-red-700 dark:text-red-400" : ""}`}>{valor}</p>
    </Card>
  );
}
