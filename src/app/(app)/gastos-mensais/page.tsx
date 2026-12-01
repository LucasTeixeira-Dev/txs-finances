import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";
import { FormularioValor } from "@/components/formularios";
import { Card, Carregando, Etiqueta, Expansivel, Linha } from "@/components/ui";
import { definirPlanejado } from "@/lib/acoes-orcamento";
import { ROTULO_FATURA, ROTULO_ORCAMENTO } from "@/lib/cadastros";
import {
  getCasa, getFaturasMes, getGastosItens, getGastosMes, getOrcamentoMes, getResumoMes, getSaldoDividas, getSaldoMetas,
  type GastoItem, type LinhaOrcamento, type SituacaoOrcamento,
} from "@/lib/dados";
import { brl, competenciaDe, dataBR, num, pct, valorParaCampo } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";

export const metadata: Metadata = { title: "Gastos mensais" };

export default function PaginaGastosMensais({ searchParams }: PageProps<"/gastos-mensais">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Gastos mensais</h1>
      <Suspense fallback={<Carregando texto="Calculando o mês…" />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/gastos-mensais">["searchParams"] }) {
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [resumo, gastos, itens, orcamento, faturas, dividas, metas] = await Promise.all([
    getResumoMes(casa.id, competencia), getGastosMes(casa.id, competencia), getGastosItens(casa.id, competencia),
    getOrcamentoMes(casa.id, competencia), getFaturasMes(casa.id, competencia), getSaldoDividas(casa.id), getSaldoMetas(casa.id),
  ]);
  const doBloco = (bloco: LinhaOrcamento["bloco"]) => orcamento.filter((o) => o.bloco === bloco);
  const orcamentoPorRef = new Map(orcamento.map((o) => [`${o.bloco}:${o.ref_id}`, o]));
  const saldoDivida = new Map(dividas.map((d) => [d.id, d.saldo]));
  const saldoMeta = new Map(metas.map((m) => [m.id, m.saldo]));
  const sobra = num(resumo?.sobra) ?? 0;

  return (
    <>
      <SeletorMes caminho="/gastos-mensais" competencia={competencia} />

      <div className="grid gap-4 sm:grid-cols-3">
        <Destaque rotulo="Entradas do mês" valor={brl(resumo?.renda)} />
        <Destaque rotulo="Sobra do mês" valor={brl(resumo?.sobra)} negativo={sobra < 0} />
        <Destaque rotulo="Ainda falta sair neste mês" valor={brl(resumo?.falta_sair_mes)} />
      </div>

      <Card titulo="Despesas da casa">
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
              const o = orcamentoPorRef.get(`consumo:${g.categoria_id}`);
              return (
                <LinhaBloco
                  key={g.categoria_id}
                  nome={g.categoria}
                  extra={g.essencial ? <Etiqueta>Essencial</Etiqueta> : null}
                  situacao={g.situacao}
                  percentual={g.pct}
                  valores={[
                    ["Planejado", brl(g.planejado)], ["Pago", brl(g.pago_conta)], ["Cartão", brl(g.cartao)],
                    ["Total", brl(g.total)], ["Diferença", brl(g.diferenca)],
                  ]}
                  detalhe={<Itens itens={itens.filter((i) => i.categoria_id === g.categoria_id)} />}
                  planejado={o && <EditarPlanejado o={o} alvo="categoria" competencia={competencia} />}
                />
              );
            })}
          </ul>
        )}
      </Card>

      <Card titulo="Cartões">
        {faturas.length === 0 ? <Vazio>Nenhuma fatura vence neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {faturas.map((f) => (
              <li key={f.id} className="flex flex-col gap-1 py-3 text-sm">
                <span className="flex flex-wrap items-center gap-2 font-medium">{f.cartao} <Etiqueta>{ROTULO_FATURA[f.situacao]}</Etiqueta></span>
                <Valores valores={[
                  ["Previsto", brl(f.previsto)], ["Fatura do banco", f.valor_informado === null ? "—" : brl(f.valor_informado)],
                  ["Pago", brl(f.pago)], ["Falta pagar", brl(f.falta_pagar)],
                ]} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Dívidas">
        {doBloco("dividas").length === 0 ? <Vazio>Nenhuma dívida com pagamento ou planejamento neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("dividas").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao}
                valores={[["Planejado", brl(o.planejado)], ["Pago no mês", brl(o.realizado)], ["Saldo", brl(saldoDivida.get(o.ref_id))]]}
                planejado={<EditarPlanejado o={o} alvo="divida" competencia={competencia} />} />
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Reservas e metas">
        {doBloco("metas").length === 0 ? <Vazio>Nenhuma meta com depósito ou planejamento neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("metas").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao}
                valores={[["Planejado", brl(o.planejado)], ["Depositado", brl(o.realizado)], ["Saldo acumulado", brl(saldoMeta.get(o.ref_id))]]}
                planejado={<EditarPlanejado o={o} alvo="meta" competencia={competencia} />} />
            ))}
          </ul>
        )}
      </Card>

      <Card titulo="Dinheiro livre de cada um">
        {doBloco("livre").length === 0 ? <Vazio>Nenhum dinheiro livre planejado ou transferido neste mês.</Vazio> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doBloco("livre").map((o) => (
              <LinhaBloco key={o.ref_id} nome={o.nome} situacao={o.situacao} percentual={o.pct}
                valores={[["Planejado", brl(o.planejado)], ["Transferido", brl(o.realizado)]]}
                planejado={<EditarPlanejado o={o} alvo="livre" competencia={competencia} />} />
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-zinc-500">O casal vê só o total transferido para a conta livre de cada um.</p>
      </Card>
    </>
  );
}

function Destaque({ rotulo, valor, negativo = false }: { rotulo: string; valor: string; negativo?: boolean }) {
  return (
    <Card>
      <p className="text-sm text-zinc-500">{rotulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${negativo ? "text-red-700 dark:text-red-400" : ""}`}>{valor}</p>
    </Card>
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
        <div className="flex flex-col items-start gap-2">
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

function EditarPlanejado({ o, alvo, competencia }: { o: LinhaOrcamento; alvo: "categoria" | "divida" | "meta" | "livre"; competencia: string }) {
  const padrao = num(o.planejado_padrao);
  return (
    <Expansivel rotulo="Planejado">
      <FormularioValor
        acao={definirPlanejado.bind(null, alvo, o.ref_id, competencia)}
        rotulo="Planejado deste mês (R$)"
        valorAtual={valorParaCampo(o.planejado_informado)}
        dica={padrao !== null
          ? `Vazio = usa o padrão (${brl(padrao)}${alvo === "categoria" ? ", soma das contas fixas" : alvo === "divida" ? ", parcela combinada" : ""}).`
          : "Vazio = sem planejamento."}
      />
    </Expansivel>
  );
}
