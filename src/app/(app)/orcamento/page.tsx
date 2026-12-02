import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoAcao, FormularioItemValor, type GrupoOpcoes } from "@/components/formularios";
import { ALVO_DO_BLOCO, EditarPlanejado, type AlvoOrcamento } from "@/components/planejado";
import { Card, Carregando, Etiqueta, Linha } from "@/components/ui";
import { copiarOrcamento, planejarItem } from "@/lib/acoes-orcamento";
import { ROTULO_ORCAMENTO } from "@/lib/cadastros";
import {
  getCasa, getCategorias, getMembros, getOrcamentoMes, getResumoMes, getSaldoDividas, getSaldoMetas, type LinhaOrcamento,
} from "@/lib/dados";
import { brl, competenciaDe, nomeMes, num, pct, somarMeses } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Orçamento" };

const BLOCOS: { bloco: LinhaOrcamento["bloco"]; titulo: string; realizado: string }[] = [
  { bloco: "receitas", titulo: "Receitas", realizado: "Recebido" },
  { bloco: "consumo", titulo: "Consumo (conta + cartão)", realizado: "Gasto" },
  { bloco: "dividas", titulo: "Dívidas", realizado: "Pago" },
  { bloco: "metas", titulo: "Metas e reservas", realizado: "Guardado" },
  { bloco: "livre", titulo: "Dinheiro livre", realizado: "Transferido" },
];

export default function PaginaOrcamento({ searchParams }: PageProps<"/orcamento">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Orçamento</h1>
      <Suspense fallback={<Carregando texto="Calculando o orçamento…" />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/orcamento">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [linhas, resumo, categorias, dividas, metas, membros] = await Promise.all([
    getOrcamentoMes(casa.id, competencia), getResumoMes(casa.id, competencia), getCategorias(casa.id),
    getSaldoDividas(casa.id), getSaldoMetas(casa.id), getMembros(casa.id),
  ]);

  // Itens que ainda não aparecem no mês (sem planejado, padrão nem realizado) podem ser planejados aqui
  const presentes = new Set(linhas.map((l) => `${ALVO_DO_BLOCO[l.bloco]}:${l.ref_id}`));
  const fora = (alvo: AlvoOrcamento, id: string) => !presentes.has(`${alvo}:${id}`);
  const grupos: GrupoOpcoes[] = [
    { rotulo: "Despesas", opcoes: categorias.filter((c) => c.ativa && c.tipo === "despesa" && fora("categoria", c.id)).map((c) => ({ valor: `categoria:${c.id}`, rotulo: c.nome })) },
    { rotulo: "Receitas", opcoes: categorias.filter((c) => c.ativa && c.tipo === "receita" && fora("categoria", c.id)).map((c) => ({ valor: `categoria:${c.id}`, rotulo: c.nome })) },
    { rotulo: "Dívidas", opcoes: dividas.filter((d) => !d.quitada && fora("divida", d.id)).map((d) => ({ valor: `divida:${d.id}`, rotulo: d.credor })) },
    { rotulo: "Metas", opcoes: metas.filter((m) => fora("meta", m.id)).map((m) => ({ valor: `meta:${m.id}`, rotulo: m.nome })) },
    { rotulo: "Dinheiro livre", opcoes: membros.filter((m) => fora("livre", m.usuario_id)).map((m) => ({ valor: `livre:${m.usuario_id}`, rotulo: m.nome })) },
  ];
  const sobraPlanejada = num(resumo?.sobra_planejada) ?? 0;

  return (
    <>
      <SeletorMes caminho="/orcamento" competencia={competencia} />


      <JanelaCadastro rotulo="Planejar item" titulo="Planejar outro item">
        <FormularioItemValor
          acao={planejarItem.bind(null, competencia)}
          grupos={grupos}
          rotuloItem="Item"
          rotuloValor="Planejado do mês (R$)"
          botao="Planejar"
        />
      </JanelaCadastro>

      <Card titulo="Planejado × realizado do mês">
        <div className="grid gap-x-8 sm:grid-cols-2">
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Planejado</p>
            <Linha rotulo="Renda" valor={brl(resumo?.renda_planejada)} />
            <Linha rotulo="(−) Consumo" valor={brl(resumo?.consumo_planejado)} />
            <Linha rotulo="(−) Dívidas" valor={brl(resumo?.dividas_planejadas)} />
            <Linha rotulo="(−) Metas" valor={brl(resumo?.metas_planejadas)} />
            <Linha rotulo="(−) Dinheiro livre" valor={brl(resumo?.livre_planejado)} />
            <Linha rotulo="= Sobra planejada" valor={brl(resumo?.sobra_planejada)} destaque negativo={sobraPlanejada < 0} />
          </div>
          <div>
            <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-zinc-500 sm:mt-0">Realizado</p>
            <Linha rotulo="Renda" valor={brl(resumo?.renda)} />
            <Linha rotulo="(−) Consumo" valor={brl(resumo?.consumo)} />
            <Linha rotulo="(−) Dívidas pagas" valor={brl(resumo?.dividas_pagas)} />
            <Linha rotulo="(−) Guardado em metas" valor={brl(resumo?.guardado_metas)} />
            <Linha rotulo="(−) Dinheiro livre" valor={brl(resumo?.dinheiro_livre)} />
            <Linha rotulo="= Sobra" valor={brl(resumo?.sobra)} destaque negativo={(num(resumo?.sobra) ?? 0) < 0} />
          </div>
        </div>
        <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <BotaoAcao acao={copiarOrcamento.bind(null, competencia)} rotulo={`Copiar planejado de ${nomeMes(somarMeses(competencia, -1))}`} />
          <p className="mt-2 text-xs text-zinc-500">Copia só o que ainda não foi planejado neste mês. Nada é copiado sozinho.</p>
        </div>
      </Card>

      {BLOCOS.map(({ bloco, titulo, realizado }) => {
        const doBloco = linhas.filter((l) => l.bloco === bloco);
        return (
          <Card key={bloco} titulo={titulo}>
            {doBloco.length === 0 ? (
              <p className="text-sm text-zinc-500">Nada planejado nem realizado neste mês.</p>
            ) : (
              <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {doBloco.map((o) => <LinhaItem key={o.ref_id} o={o} realizado={realizado} competencia={competencia} />)}
              </ul>
            )}
          </Card>
        );
      })}

    </>
  );
}

function LinhaItem({ o, realizado, competencia }: { o: LinhaOrcamento; realizado: string; competencia: string }) {
  const p = num(o.pct);
  const informado = o.planejado_informado !== null;
  return (
    <li className="flex flex-col gap-2 py-3 text-sm">
      <span className="flex flex-wrap items-center gap-2 font-medium">
        {o.nome}
        {o.essencial && <Etiqueta>Essencial</Etiqueta>}
        <Etiqueta>{ROTULO_ORCAMENTO[o.situacao]}{p !== null && o.situacao !== "vazio" ? ` · ${pct(p)}` : ""}</Etiqueta>
      </span>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-600 dark:text-zinc-400">
        <div className="flex gap-1"><dt>Planejado</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{brl(o.planejado)}</dd></div>
        <div className="flex gap-1"><dt>{realizado}</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{brl(o.realizado)}</dd></div>
        <div className="flex gap-1"><dt>Diferença</dt><dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{brl(o.diferenca)}</dd></div>
        <div className="flex gap-1"><dt>Origem</dt><dd>{informado ? "digitado" : num(o.planejado_padrao) !== null ? "padrão" : "—"}</dd></div>
      </dl>
      <div className="flex flex-col items-start"><EditarPlanejado o={o} competencia={competencia} /></div>
    </li>
  );
}
