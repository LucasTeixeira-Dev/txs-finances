import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { JanelaCadastro } from "@/components/janela";
import { FormularioReajuste, FormularioRemocao } from "@/components/recorrencias";
import { Card, Carregando, Etiqueta, Expansivel, Linha } from "@/components/ui";
import { opcoesCategoria, ROTULO_ORCAMENTO } from "@/lib/cadastros";
import { getCasa, getCategorias, getPrevistosMes, type PrevistoMes } from "@/lib/dados";
import { brl, competenciaDe, mesParam, nomeMes, num, pct, somarMeses } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";
import { encerrarPrevisto, reajustarPrevisto } from "./actions";
import { FormularioPrevisto } from "./formulario";

export const metadata: Metadata = { title: "Previstos" };

export default function PaginaPrevistos({ searchParams }: PageProps<"/previstos">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Previstos</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/previstos">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [previstos, categorias] = await Promise.all([getPrevistosMes(casa.id, competencia), getCategorias(casa.id)]);
  const soma = (campo: keyof PrevistoMes) => previstos.reduce((t, p) => t + (num(p[campo] as string) ?? 0), 0);
  const reservado = previstos.reduce((t, p) => t + Math.max(0, num(p.saldo) ?? 0), 0);

  return (
    <>
      <SeletorMes caminho="/previstos" competencia={competencia} />

      <JanelaCadastro rotulo="Novo previsto"
        descricao="Gastos que acontecem quase todo mês mas variam (pets, beleza, lazer, farmácia). Funciona como uma caixinha, sem rendimento.">
        <FormularioPrevisto categorias={opcoesCategoria(categorias, "despesa")} mesPadrao={mesParam(competencia)} />
      </JanelaCadastro>

      <Card titulo={`Caixinhas em ${nomeMes(competencia)}`}>
        <Linha rotulo="Entra neste mês" valor={brl(soma("aporte"))} />
        <Linha rotulo="Acumulado dos meses anteriores" valor={brl(soma("acumulado"))} />
        <Linha rotulo="Disponível" valor={brl(soma("disponivel"))} />
        <Linha rotulo="Já gasto" valor={brl(soma("gasto"))} />
        <Linha rotulo="Ainda reservado" valor={brl(reservado)} destaque />
        <p className="mt-2 text-xs text-zinc-500">
          O que ainda está reservado já desconta da sobra planejada e aparece em &ldquo;ainda falta sair&rdquo; (Painel,
          Orçamento e Gastos mensais). Se uma caixinha estourar, o excesso sai da sobra e ela recomeça do zero no mês seguinte.
        </p>
      </Card>

      <Card titulo={`Previstos (${previstos.length})`}>
        {previstos.length === 0 ? (
          <p className="text-sm text-zinc-500">
            Nenhum previsto neste mês. Cadastre em <strong>+ Novo previsto</strong> (ex.: Pets 500, Beleza 300, Lazer 1.500).
          </p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {previstos.map((p) => <ItemPrevisto key={p.previsto_id} p={p} competencia={competencia} />)}
          </ul>
        )}
      </Card>
    </>
  );
}

function ItemPrevisto({ p, competencia }: { p: PrevistoMes; competencia: string }) {
  const usado = Math.max(0, Math.min(100, num(p.pct) ?? 0));
  const estourou = (num(p.estourou) ?? 0) > 0;
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-col gap-1 text-sm">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {p.categoria}
          <Etiqueta>{ROTULO_ORCAMENTO[p.situacao]}</Etiqueta>
          {p.aporte_informado && <Etiqueta>Valor do orçamento neste mês</Etiqueta>}
        </span>
        <span>
          {estourou ? (
            <>Estourou <strong className="tabular-nums text-red-700 dark:text-red-400">{brl(p.estourou)}</strong></>
          ) : (
            <>Sobra <strong className="tabular-nums">{brl(p.saldo)}</strong></>
          )}
          <span className="text-zinc-500"> · gasto {brl(p.gasto)} de {brl(p.disponivel)} ({pct(p.pct)})</span>
        </span>
        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar"
          aria-valuenow={usado} aria-valuemin={0} aria-valuemax={100} aria-label={`${p.categoria}: ${pct(p.pct)} usado`}>
          <div className={`h-full rounded-full ${estourou ? "bg-red-600" : "bg-emerald-700"}`} style={{ width: `${usado}%` }} />
        </div>
        <span className="text-xs text-zinc-500">
          {brl(p.valor_previsto)}/mês · entrou {brl(p.aporte)} + acumulado {brl(p.acumulado)}
          {p.fim_mes && <> · termina em {nomeMes(p.fim_mes)}</>}
        </span>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Expansivel rotulo="Novo valor a partir de">
          <FormularioReajuste acao={reajustarPrevisto.bind(null, p.previsto_id)} valorAtual={p.valor_previsto}
            mesPadrao={mesParam(somarMeses(competencia, 1))} />
        </Expansivel>
        <Expansivel rotulo="Encerrar">
          <FormularioRemocao acao={encerrarPrevisto.bind(null, p.previsto_id)} mesPadrao={mesParam(competencia)}
            dica="Último mês em que a caixinha vale. O que sobrar nela volta para o pote." />
        </Expansivel>
      </div>
    </li>
  );
}
