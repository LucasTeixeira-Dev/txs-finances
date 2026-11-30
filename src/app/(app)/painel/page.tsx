import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando, Linha } from "@/components/ui";
import { getCasa, getIndicadores, getPosicao, getResumoMes } from "@/lib/dados";
import { brl, competenciaDe, num, pct } from "@/lib/format";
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
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [resumo, indicadores, posicao] = await Promise.all([
    getResumoMes(casa.id, competencia),
    getIndicadores(casa.id, competencia),
    getPosicao(casa.id),
  ]);

  const sobra = num(resumo?.sobra) ?? 0;

  return (
    <>
      <SeletorMes caminho="/painel" competencia={competencia} />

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
    </>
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
