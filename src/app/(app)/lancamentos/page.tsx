import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoExcluir } from "@/components/formularios";
import { Card, Carregando, Etiqueta, Expansivel, Linha } from "@/components/ui";
import { opcoesCategoria, opcoesConta, ROTULO_LANCAMENTO, ROTULO_NATUREZA_RECEITA } from "@/lib/cadastros";
import { ColunasDuplas } from "@/components/graficos";
import {
  getCasa, getCategorias, getContas, getLancamentos, getReceitasDespesasPeriodo, getSaldoDividas, type Lancamento,
} from "@/lib/dados";
import { brl, competenciaDe, dataBR, hojeISO, mesParam, nomeMes, num } from "@/lib/format";
import { colunasLancamentos, ultimosMeses } from "@/lib/graficos-dados";
import { SeletorMes } from "../seletor-mes";
import { FormularioComprovante } from "@/components/comprovante";
import { excluirLancamento, removerComprovante, salvarComprovante } from "./actions";
import { FormularioLancamento, type OpcoesLancamento } from "./formulario";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Lançamentos" };

const FILTROS = [
  { valor: "", rotulo: "Todos" },
  { valor: "despesa", rotulo: "Despesas" },
  { valor: "receita", rotulo: "Receitas" },
  { valor: "transferencia", rotulo: "Transferências" },
  { valor: "pagamento_fatura", rotulo: "Faturas" },
  { valor: "pagamento_divida", rotulo: "Dívidas" },
  { valor: "aporte_meta", rotulo: "Metas" },
] as const;
const FILTRAVEIS = new Set<string>(FILTROS.map((f) => f.valor));

/** Tipos que esta tela edita; pagamentos de fatura, dívida e meta são lançados nas abas deles (aqui só se exclui). */
const EDITAVEIS = new Set(["despesa", "receita", "transferencia"]);

export default function PaginaLancamentos({ searchParams }: PageProps<"/lancamentos">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Lançamentos</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/lancamentos">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const params = await searchParams;
  const competencia = competenciaDe(params.mes);
  const filtro = typeof params.tipo === "string" && FILTRAVEIS.has(params.tipo) ? params.tipo : "";
  const casa = await getCasa();
  const meses = ultimosMeses(competencia);
  const [lancamentos, contas, categorias, dividas, periodo] = await Promise.all([
    getLancamentos(casa.id, competencia),
    getContas(casa.id),
    getCategorias(casa.id),
    getSaldoDividas(casa.id),
    getReceitasDespesasPeriodo(casa.id, meses[0], competencia),
  ]);
  const hoje = hojeISO();
  const opcoes: OpcoesLancamento = {
    contasPote: opcoesConta(contas),
    contasComLivre: opcoesConta(contas, { comLivre: true }),
    categoriasDespesa: opcoesCategoria(categorias, "despesa"),
    categoriasReceita: opcoesCategoria(categorias, "receita"),
    dividas: dividas.filter((d) => !d.quitada).map((d) => ({
      valor: d.id, rotulo: d.credor, saldo: num(d.saldo) ?? 0, proxima: num(d.proxima_parcela),
      parcela: d.num_parcelas !== null ? `${(d.parcelas_pagas ?? 0) + 1} de ${d.num_parcelas}` : null,
    })),
  };
  // Totais do mês (só os ativos): pagar dívida não é despesa, então aparece separado
  const ativos = lancamentos.filter((l) => l.status === "efetivado");
  const total = (tipo: Lancamento["tipo"]) => ativos.filter((l) => l.tipo === tipo).reduce((t, l) => t + (num(l.valor) ?? 0), 0);
  const nomeConta = new Map(contas.map((c) => [c.id, c.rotulo]));
  const nomeCategoria = new Map(categorias.map((c) => [c.id, c.nome]));
  const lista = !filtro ? lancamentos
    : filtro === "aporte_meta" ? lancamentos.filter((l) => l.tipo === "aporte_meta" || l.tipo === "resgate_meta")
    : lancamentos.filter((l) => l.tipo === filtro);
  const mes = mesParam(competencia);

  return (
    <>
      <SeletorMes caminho="/lancamentos" competencia={competencia} />

      <JanelaCadastro rotulo="Novo lançamento">
        <FormularioLancamento opcoes={opcoes} hoje={hoje} tipos={["despesa", "receita", "transferencia", "pagamento_divida"]} />
      </JanelaCadastro>

      <div className="grid gap-4 md:grid-cols-2">
        <Card titulo="Receitas × despesas · 6 meses">
          <ColunasDuplas
            meses={colunasLancamentos(meses, periodo)}
            series={["Receitas", "Despesas"]}
            diferenca={{ rotulo: "Diferença", alertaSeNegativa: true }}
            vazio="Ainda não há receitas nem despesas lançadas nestes meses."
          />
        </Card>
        <Card titulo={`Totais de ${nomeMes(competencia)}`}>
          <Linha rotulo="Receitas" valor={brl(total("receita"))} />
          <Linha rotulo="Despesas" valor={brl(total("despesa"))} />
          <Linha rotulo="Receitas − despesas" valor={brl(total("receita") - total("despesa"))} destaque
            negativo={total("receita") - total("despesa") < 0} />
          <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <Linha rotulo="Dívidas pagas" valor={brl(total("pagamento_divida"))} />
            <Linha rotulo="Faturas pagas" valor={brl(total("pagamento_fatura"))} />
            <Linha rotulo="Guardado em metas" valor={brl(total("aporte_meta") - total("resgate_meta"))} />
            <Linha rotulo="Transferências" valor={brl(total("transferencia"))} />
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Só o que foi lançado. Compras no cartão entram na fatura, em Cartões. Pagar dívida ou fatura e guardar em meta não é despesa.
          </p>
        </Card>
      </div>


      <Card titulo={`Lançamentos do mês (${lista.length})`}>
        <nav aria-label="Filtrar por tipo" className="mb-3 flex flex-wrap gap-2 text-sm">
          {FILTROS.map((f) => (
            <Link
              key={f.valor}
              href={`/lancamentos?mes=${mes}${f.valor ? `&tipo=${f.valor}` : ""}`}
              aria-current={filtro === f.valor ? "page" : undefined}
              className={`rounded-full border px-3 py-1 ${filtro === f.valor ? "border-emerald-700 bg-emerald-700 text-white" : "border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"}`}
            >
              {f.rotulo}
            </Link>
          ))}
        </nav>
        {lista.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhum lançamento {filtro ? "desse tipo " : ""}neste mês.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {lista.map((l) => (
              <Item key={l.id} l={l} nomeConta={nomeConta} nomeCategoria={nomeCategoria} opcoes={opcoes} hoje={hoje} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

type PropsItem = {
  l: Lancamento;
  nomeConta: Map<string, string>;
  nomeCategoria: Map<string, string>;
  opcoes: OpcoesLancamento;
  hoje: string;
};

function Item({ l, nomeConta, nomeCategoria, opcoes, hoje }: PropsItem) {
  const origem = l.conta_origem_id ? nomeConta.get(l.conta_origem_id) ?? "—" : null;
  const destino = l.conta_destino_id ? nomeConta.get(l.conta_destino_id) ?? "—" : null;
  const contas = origem && destino ? `${origem} → ${destino}` : origem ? `saiu de ${origem}` : destino ? `entrou em ${destino}` : "";
  const cancelado = l.status === "cancelado";
  const futuro = l.data > hoje && !cancelado;
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex items-start justify-between gap-4 text-sm">
        <div className="flex flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2 font-medium">
            <span className={cancelado ? "text-zinc-500 line-through" : undefined}>{l.descricao}</span>
            {cancelado && <Etiqueta>Cancelado</Etiqueta>}
            <Etiqueta>{ROTULO_LANCAMENTO[l.tipo]}</Etiqueta>
            {l.natureza_receita && <Etiqueta>Renda {ROTULO_NATUREZA_RECEITA[l.natureza_receita].toLowerCase()}</Etiqueta>}
            {l.recorrencia_id && l.tipo === "despesa" && <Etiqueta>Conta do mês</Etiqueta>}
            {futuro && <Etiqueta>Agendado</Etiqueta>}
          </span>
          <span className="text-zinc-500">
            {dataBR(l.data)}
            {l.categoria_id && ` · ${nomeCategoria.get(l.categoria_id) ?? "—"}`}
            {contas && ` · ${contas}`}
          </span>
          {l.observacao && <span className="text-zinc-500">{l.observacao}</span>}
          {l.comprovante_path && (
            <a href={`/lancamentos/comprovante/${l.id}`} target="_blank" rel="noopener noreferrer"
              className="self-start text-emerald-700 hover:underline dark:text-emerald-400">
              <span aria-hidden>📎 </span>Ver comprovante
            </a>
          )}
        </div>
        <span className={`shrink-0 font-semibold tabular-nums ${cancelado ? "text-zinc-500 line-through" : ""}`}>
          {cancelado && <span className="sr-only">Cancelado: </span>}
          {l.tipo === "receita" ? "+ " : l.tipo === "transferencia" ? "" : "− "}
          {brl(l.valor)}
        </span>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {EDITAVEIS.has(l.tipo) && !cancelado && (
          <Expansivel rotulo="Editar">
            <FormularioLancamento lancamento={l} opcoes={opcoes} hoje={hoje} />
          </Expansivel>
        )}
        <Expansivel rotulo={l.comprovante_path ? "Trocar comprovante" : "Anexar comprovante"}>
          <FormularioComprovante acao={salvarComprovante.bind(null, l.id)} remover={removerComprovante.bind(null, l.id)}
            temComprovante={Boolean(l.comprovante_path)} />
        </Expansivel>
        <BotaoExcluir acao={excluirLancamento.bind(null, l.id)}
          confirmacao={`Excluir o lançamento "${l.descricao}"?${l.comprovante_path ? " O comprovante é apagado junto." : ""} Não dá para desfazer.`} />
      </div>
    </li>
  );
}
