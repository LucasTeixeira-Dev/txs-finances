import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { BotaoAcao, FormularioItemValor, type GrupoOpcoes } from "@/components/formularios";
import { JanelaCadastro } from "@/components/janela";
import { ListaMedidores } from "@/components/graficos";
import { ALVO_DO_BLOCO, EditarPlanejado, type AlvoOrcamento } from "@/components/planejado";
import { Card, Carregando, Etiqueta, Expansivel, Linha, OQueE } from "@/components/ui";
import { copiarOrcamento, planejarItem } from "@/lib/acoes-orcamento";
import { ROTULO_ORCAMENTO } from "@/lib/cadastros";
import {
  getCasa, getCategorias, getGastosItens, getGastosMes, getIndicadores, getMembros, getOrcamentoMes, getPosicao, getResumoMes,
  getSaldoDividas, getSaldoMetas, type GastoItem, type LinhaOrcamento, type SituacaoOrcamento,
} from "@/lib/dados";
import { EXPLICACAO } from "@/lib/explicacoes";
import { medidoresGastos } from "@/lib/graficos-dados";
import { brl, competenciaDe, dataBR, nomeMes, num, pct, somarMeses } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";

export const metadata: Metadata = { title: "Planejamento" };

/**
 * Plano do mês: o planejado e o que aconteceu, lado a lado, por bloco (receitas, despesas, dívidas, metas,
 * dinheiro livre). Junta as antigas telas Orçamento (C16) e Gastos mensais (RF18): cada linha mostra
 * planejado × realizado e tem o "Ajustar planejado".
 */
export default function PaginaPlanejamento({ searchParams }: PageProps<"/planejamento">) {
  return (
    <Suspense fallback={<Carregando texto="Calculando o mês…" />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/planejamento">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [resumo, linhas, gastos, itens, categorias, dividas, metas, membros, indicadores, posicao] = await Promise.all([
    getResumoMes(casa.id, competencia), getOrcamentoMes(casa.id, competencia), getGastosMes(casa.id, competencia),
    getGastosItens(casa.id, competencia), getCategorias(casa.id), getSaldoDividas(casa.id), getSaldoMetas(casa.id),
    getMembros(casa.id), getIndicadores(casa.id, competencia), getPosicao(casa.id),
  ]);

  const doBloco = (bloco: LinhaOrcamento["bloco"]) => linhas.filter((l) => l.bloco === bloco);
  const linhaPorRef = new Map(linhas.map((o) => [`${o.bloco}:${o.ref_id}`, o]));
  const saldoDivida = new Map(dividas.map((d) => [d.id, d.saldo]));
  const saldoMeta = new Map(metas.map((m) => [m.id, m.saldo]));

  // Itens que ainda não aparecem no mês (sem planejado, valor automático nem realizado) podem ser planejados aqui
  const presentes = new Set(linhas.map((l) => `${ALVO_DO_BLOCO[l.bloco]}:${l.ref_id}`));
  const fora = (alvo: AlvoOrcamento, id: string) => !presentes.has(`${alvo}:${id}`);
  const grupos: GrupoOpcoes[] = [
    { rotulo: "Despesas", opcoes: categorias.filter((c) => c.ativa && c.tipo === "despesa" && fora("categoria", c.id)).map((c) => ({ valor: `categoria:${c.id}`, rotulo: c.nome })) },
    { rotulo: "Receitas", opcoes: categorias.filter((c) => c.ativa && c.tipo === "receita" && fora("categoria", c.id)).map((c) => ({ valor: `categoria:${c.id}`, rotulo: c.nome })) },
    { rotulo: "Dívidas", opcoes: dividas.filter((d) => !d.quitada && fora("divida", d.id)).map((d) => ({ valor: `divida:${d.id}`, rotulo: d.credor })) },
    { rotulo: "Metas", opcoes: metas.filter((m) => fora("meta", m.id)).map((m) => ({ valor: `meta:${m.id}`, rotulo: m.nome })) },
    { rotulo: "Dinheiro livre", opcoes: membros.filter((m) => fora("livre", m.usuario_id)).map((m) => ({ valor: `livre:${m.usuario_id}`, rotulo: m.nome })) },
  ];

  return (
    <>
      <SeletorMes caminho="/planejamento" competencia={competencia} />

      <div className="flex flex-col items-start gap-2">
        <div className="flex flex-wrap items-start gap-2">
          <BotaoAcao acao={copiarOrcamento.bind(null, competencia)} rotulo={`Copiar planejado de ${nomeMes(somarMeses(competencia, -1))}`} />
          <JanelaCadastro rotulo="Planejar outro item" titulo="Planejar outro item">
            <FormularioItemValor
              acao={planejarItem.bind(null, competencia)}
              grupos={grupos}
              rotuloItem="Item"
              rotuloValor="Planejado do mês (R$)"
              botao="Planejar"
            />
          </JanelaCadastro>
        </div>
        <p className="text-xs text-zinc-500">
          Copiar traz só o que ainda não foi planejado neste mês; nada é copiado sozinho. Cada linha abaixo tem
          &ldquo;Ajustar planejado&rdquo; para mudar o valor só deste mês.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card titulo="Despesas por categoria · gasto × planejado">
          <ListaMedidores itens={medidoresGastos(gastos)} vazio="Nenhum gasto nem planejamento neste mês." />
        </Card>
        <Card titulo={`Resumo de ${nomeMes(competencia)}`}>
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-zinc-500">
              <tr><th className="sr-only">Item</th><th className="text-right font-medium">Planejado</th><th className="text-right font-medium">Realizado</th></tr>
            </thead>
            <tbody>
              <LinhaResumo rotulo="Renda" plan={resumo?.renda_planejada} real={resumo?.renda} />
              <LinhaResumo rotulo="(−) Consumo" plan={resumo?.consumo_planejado} real={resumo?.consumo} />
              <LinhaResumo rotulo="(−) Dívidas" plan={resumo?.dividas_planejadas} real={resumo?.dividas_pagas} />
              <LinhaResumo rotulo="(−) Metas" plan={resumo?.metas_planejadas} real={resumo?.guardado_metas} />
              <LinhaResumo rotulo="(−) Investido" real={resumo?.investido} />
              <LinhaResumo rotulo="(−) Dinheiro livre" plan={resumo?.livre_planejado} real={resumo?.dinheiro_livre} />
              <LinhaResumo rotulo="= Sobra" plan={resumo?.sobra_planejada} real={resumo?.sobra} destaque />
            </tbody>
          </table>
          <OQueE>{EXPLICACAO.sobra}</OQueE>
          <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <Linha rotulo="Taxa de poupança" valor={pct(indicadores?.taxa_poupanca)} />
            <Linha rotulo="Consumo essencial" valor={pct(indicadores?.pct_essencial)} />
            <Linha rotulo="Comprometimento com contas fixas" valor={pct(indicadores?.comprometimento_fixas)} />
            <Linha rotulo="Patrimônio líquido hoje" valor={brl(posicao?.patrimonio_liquido)} negativo={(num(posicao?.patrimonio_liquido) ?? 0) < 0} />
          </div>
        </Card>
      </div>

      <Card titulo="Receitas">
        {doBloco("receitas").length === 0 ? <Vazio>Nada planejado nem recebido neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("receitas").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao} percentual={o.pct}
                valores={[["Planejado", brl(o.planejado)], ["Recebido", brl(o.realizado)], ["Diferença", brl(o.diferenca)], ["Definido", definido(o)]]}
                planejado={<EditarPlanejado o={o} competencia={competencia} />} />
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Despesas por categoria">
        <div className="mb-3">
          <Linha rotulo="Pago pela conta" valor={brl(resumo?.consumo_conta)} />
          <Linha rotulo="No cartão (faturas que vencem no mês)" valor={brl(resumo?.consumo_cartao)} />
          <Linha rotulo="Total de consumo" valor={brl(resumo?.consumo)} destaque />
        </div>
        {gastos.length === 0 ? (
          <Vazio>Nenhuma despesa nem planejamento neste mês.</Vazio>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {gastos.map((g) => {
              const o = linhaPorRef.get(`consumo:${g.categoria_id}`);
              return (
                <LinhaBloco
                  key={g.categoria_id}
                  nome={g.categoria}
                  extra={g.essencial ? <Etiqueta>Essencial</Etiqueta> : null}
                  situacao={g.situacao}
                  percentual={g.pct}
                  valores={[
                    ["Planejado", brl(g.planejado)], ["Pago", brl(g.pago_conta)], ["Cartão", brl(g.cartao)],
                    ["Total", brl(g.total)], ["Diferença", brl(g.diferenca)], ...(o ? [["Definido", definido(o)] as [string, string]] : []),
                  ]}
                  detalhe={<Itens itens={itens.filter((i) => i.categoria_id === g.categoria_id)} />}
                  planejado={o && <EditarPlanejado o={o} competencia={competencia} />}
                />
              );
            })}
          </ul>
        )}
      </Card>

      <Card titulo="Dívidas">
        {doBloco("dividas").length === 0 ? <Vazio>Nenhuma dívida com pagamento ou planejamento neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("dividas").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao}
                valores={[["Planejado", brl(o.planejado)], ["Pago no mês", brl(o.realizado)], ["Saldo", brl(saldoDivida.get(o.ref_id))], ["Definido", definido(o)]]}
                planejado={<EditarPlanejado o={o} competencia={competencia} />} />
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Metas e reservas">
        {doBloco("metas").length === 0 ? <Vazio>Nenhuma meta com depósito ou planejamento neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("metas").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao}
                valores={[["Planejado", brl(o.planejado)], ["Guardado", brl(o.realizado)], ["Saldo acumulado", brl(saldoMeta.get(o.ref_id))], ["Definido", definido(o)]]}
                planejado={<EditarPlanejado o={o} competencia={competencia} />} />
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Dinheiro livre de cada um">
        {doBloco("livre").length === 0 ? <Vazio>Nenhum dinheiro livre planejado ou transferido neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("livre").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao} percentual={o.pct}
                valores={[["Planejado", brl(o.planejado)], ["Transferido", brl(o.realizado)], ["Definido", definido(o)]]}
                planejado={<EditarPlanejado o={o} competencia={competencia} />} />
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-zinc-500">O casal vê só o total transferido para a conta livre de cada um.</p>
      </Card>
    </>
  );
}

/** Quem definiu o planejado da linha: a pessoa (valor digitado) ou o app (valor automático do bloco). */
function definido(o: LinhaOrcamento): string {
  if (o.planejado_informado !== null) return "por você";
  return num(o.planejado_padrao) !== null ? "automaticamente" : "—";
}

/** Uma linha do resumo do mês: planejado e realizado lado a lado (sem planejado: "—"). */
function LinhaResumo({ rotulo, plan, real, destaque = false }: {
  rotulo: string; plan?: string | number | null; real?: string | number | null; destaque?: boolean;
}) {
  const vermelho = (v: string | number | null | undefined) => destaque && (num(v) ?? 0) < 0 ? "text-red-700 dark:text-red-400" : "";
  return (
    <tr className={`border-t border-zinc-200 dark:border-zinc-800 ${destaque ? "font-semibold" : ""}`}>
      <th scope="row" className="py-1.5 text-left font-normal">{destaque ? <strong>{rotulo}</strong> : rotulo}</th>
      <td className={`text-right ${vermelho(plan)}`}>{plan === undefined ? "—" : brl(plan)}</td>
      <td className={`text-right ${vermelho(real)}`}>{brl(real)}</td>
    </tr>
  );
}

function Vazio({ children }: { children: ReactNode }) {
  return <p className="text-sm text-zinc-500">{children}</p>;
}

function Valores({ valores }: { valores: [string, string][] }) {
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-zinc-600 dark:text-zinc-400">
      {valores.map(([rotulo, valor]) => (
        <div key={rotulo} className="flex gap-1">
          <dt>{rotulo}</dt>
          <dd className="font-medium tabular-nums text-zinc-900 dark:text-zinc-100">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}

type PropsLinha = {
  nome: string;
  extra?: ReactNode;
  situacao: SituacaoOrcamento;
  percentual?: string | number | null;
  valores: [string, string][];
  detalhe?: ReactNode;
  planejado?: ReactNode;
};

function LinhaBloco({ nome, extra, situacao, percentual, valores, detalhe, planejado }: PropsLinha) {
  const p = num(percentual);
  return (
    <li className="flex flex-col gap-2 py-3 text-sm">
      <span className="flex flex-wrap items-center gap-2 font-medium">
        {nome} {extra}
        <Etiqueta>{ROTULO_ORCAMENTO[situacao]}{p !== null && situacao !== "vazio" ? ` · ${pct(p)}` : ""}</Etiqueta>
      </span>
      <Valores valores={valores} />
      {(detalhe || planejado) && (
        <div className="flex flex-wrap items-start gap-2">
          {detalhe && <Expansivel rotulo="Ver itens">{detalhe}</Expansivel>}
          {planejado}
        </div>
      )}
    </li>
  );
}

/** Os itens que formam o Pago e o Cartão da categoria (C22): cada Pix/boleto e cada parcela, com quem usou. */
function Itens({ itens }: { itens: GastoItem[] }) {
  if (itens.length === 0) return <Vazio>Nenhum gasto nesta categoria no mês.</Vazio>;
  return (
    <ul className="flex flex-col gap-2 text-sm">
      {itens.map((i, n) => (
        <li key={n} className="flex items-start justify-between gap-4">
          <span className="flex flex-col">
            <span>{i.descricao}</span>
            <span className="flex flex-wrap items-center gap-1 text-xs text-zinc-500">
              {dataBR(i.data)} · {i.origem === "conta" ? "pela conta" : `${i.cartao} ${i.parcela}`}
              {i.quem_usou && i.cor && (
                <span className="inline-flex items-center gap-1" style={{ color: i.cor }}>
                  <span aria-hidden className="size-2 rounded-full" style={{ backgroundColor: i.cor }} /> {i.quem_usou}
                </span>
              )}
            </span>
          </span>
          <span className="shrink-0 tabular-nums">{brl(i.valor)}</span>
        </li>
      ))}
    </ul>
  );
}
