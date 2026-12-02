import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, Carregando, Etiqueta, Linha } from "@/components/ui";
import { carregarContexto, LinhaRecorrencia } from "@/components/linha-recorrencia";
import { FormularioRecorrencia } from "@/components/recorrencias";
import { opcoesConta, ROTULO_NATUREZA_RECEITA } from "@/lib/cadastros";
import { getCasa, getContas, getEntradasMes, getRecorrenciasMes, getResumoMes } from "@/lib/dados";
import { brl, competenciaDe, dataBR, mesParam } from "@/lib/format";
import { FormularioLancamento } from "../lancamentos/formulario";
import { SeletorMes } from "../seletor-mes";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Entrada mensal" };

export default function PaginaEntradaMensal({ searchParams }: PageProps<"/entrada-mensal">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Entrada mensal</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/entrada-mensal">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [recorrencias, entradas, resumo, ctx, contas] = await Promise.all([
    getRecorrenciasMes(casa.id, competencia),
    getEntradasMes(casa.id, competencia),
    getResumoMes(casa.id, competencia),
    carregarContexto(casa.id, competencia, "receita"),
    getContas(casa.id),
  ]);
  const fixas = recorrencias.filter((r) => r.tipo === "receita");
  const lancadas = entradas.filter((e) => e.natureza !== "fixa");
  const mes = mesParam(competencia);

  return (
    <>
      <SeletorMes caminho="/entrada-mensal" competencia={competencia} />

      <div className="flex flex-wrap items-start justify-end gap-2">
        <JanelaCadastro rotulo="Entrada variável ou avulsa" titulo="Nova entrada variável ou avulsa"
          descricao="Vendas, comissões, um freela: lançada quando o dinheiro entra, não se repete.">
          <FormularioLancamento
            tipos={["receita"]}
            hoje={ctx.hoje}
            opcoes={{ contasPote: opcoesConta(contas), contasComLivre: [], categoriasDespesa: [], categoriasReceita: ctx.opcoes.categorias }}
          />
        </JanelaCadastro>
        <JanelaCadastro rotulo="Nova renda fixa"
          descricao="Renda que se repete todo mês (salários). Aparece até ser removida, e o botão Receber confirma o valor que entrou.">
          <FormularioRecorrencia
            tipo="receita"
            natureza="fixa"
            categorias={ctx.opcoes.categorias}
            contas={ctx.opcoes.contas}
            cartoes={[]}
            membros={ctx.opcoes.membros}
            usuarioId={ctx.usuarioId}
            mesPadrao={mes}
          />
        </JanelaCadastro>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card titulo="Quanto entrou no mês">
          <Linha rotulo="Renda fixa recebida" valor={brl(resumo?.renda_fixa)} />
          <Linha rotulo="Renda variável" valor={brl(resumo?.renda_variavel)} />
          <Linha rotulo="Renda avulsa" valor={brl(resumo?.renda_avulsa)} />
          <Linha rotulo="Total recebido" valor={brl(resumo?.renda)} destaque />
        </Card>
        <Card titulo="Rendas fixas: previsto × recebido">
          <Linha rotulo="Previsto no mês" valor={brl(resumo?.entradas_previstas)} />
          <Linha rotulo="Recebido" valor={brl(resumo?.renda_fixa)} />
          <Linha rotulo="Ainda falta receber" valor={brl(resumo?.entradas_pendentes)} destaque />
        </Card>
      </div>

      <Card titulo={`Rendas fixas do mês (${fixas.length})`}>
        {fixas.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhuma renda fixa neste mês. Cadastre os salários em + Nova renda fixa.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {fixas.map((r) => <LinhaRecorrencia key={r.recorrencia_id} r={r} ctx={ctx} />)}
          </ul>
        )}
      </Card>

      <Card titulo={`Variáveis e avulsas recebidas (${lancadas.length})`}>
        {lancadas.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhuma renda variável ou avulsa neste mês.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {lancadas.map((e) => (
              <li key={e.lancamento_id} className="flex items-start justify-between gap-4 py-3 text-sm">
                <span className="flex flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2 font-medium">
                    {e.descricao}
                    <Etiqueta>{ROTULO_NATUREZA_RECEITA[e.natureza]}</Etiqueta>
                  </span>
                  <span className="text-zinc-500">{dataBR(e.data)} · {ctx.nomes.categoria.get(e.categoria_id) ?? "—"}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">+ {brl(e.recebido)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-zinc-500">
          Para editar ou excluir, use a aba <Link href={`/lancamentos?mes=${mes}&tipo=receita`} className="text-emerald-700 underline dark:text-emerald-400">Lançamentos</Link>.
        </p>
      </Card>
    </>
  );
}
