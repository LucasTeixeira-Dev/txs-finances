import { connection } from "next/server";
import Link from "next/link";
import { JanelaCadastro } from "@/components/janela";
import { carregarContexto, LinhaRecorrencia } from "@/components/linha-recorrencia";
import { FormularioRecorrencia } from "@/components/recorrencias";
import { ColunasDuplas } from "@/components/graficos";
import { Card, Etiqueta, Linha, OQueE } from "@/components/ui";
import { opcoesConta, ROTULO_NATUREZA_RECEITA, TIPOS_RECORRENCIA } from "@/lib/cadastros";
import {
  getCasa, getContas, getEntradasMes, getRecorrenciasMes, getResumoMes, getResumoMeses, getValoresContasMeses, type RecorrenciaMes,
} from "@/lib/dados";
import { EXPLICACAO } from "@/lib/explicacoes";
import { brl, competenciaDe, dataBR, mesParam, nomeMes, num } from "@/lib/format";
import { colunasAPagar, colunasResumo, totaisAPagar, ultimosMeses } from "@/lib/graficos-dados";
import { FormularioLancamento } from "../lancamentos/formulario";
import { SeletorMes } from "../seletor-mes";

type Props = {
  tipo: "receita" | "despesa";
  caminho: "/contas" | "/contas/pagar";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const soma = (itens: RecorrenciaMes[], valor: (r: RecorrenciaMes) => string | number | null) =>
  itens.reduce((t, r) => t + (num(valor(r)) ?? 0), 0);
// Não cobrada também sai das abertas: não falta pagar nada dela neste mês
const feita = (r: RecorrenciaMes) => r.situacao === "paga" || r.situacao === "recebida" || r.situacao === "nao_cobrada";

/**
 * Contas do mês › A receber (receitas) ou A pagar (despesas): totais, as contas do mês agrupadas em
 * fixas, variáveis e avulsas (C14) e o cadastro com a escolha do tipo.
 */
export async function VisaoContas({ tipo, caminho, searchParams }: Props) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const receita = tipo === "receita";
  const meses = ultimosMeses(competencia);
  const [recorrencias, resumos, ctx, contas, entradas, valoresMeses] = await Promise.all([
    getRecorrenciasMes(casa.id, competencia),
    // A receber: o gráfico usa o resumo dos 6 meses (o último é o do mês); A pagar: só o do mês
    receita ? getResumoMeses(casa.id, meses) : getResumoMes(casa.id, competencia).then((r) => [r]),
    carregarContexto(casa.id, competencia, tipo),
    getContas(casa.id),
    receita ? getEntradasMes(casa.id, competencia) : Promise.resolve([]),
    receita ? Promise.resolve([]) : getValoresContasMeses(casa.id, meses, "despesa"),
  ]);
  const resumo = resumos.at(-1) ?? null;
  const doMes = recorrencias.filter((r) => r.tipo === tipo);
  const grupos = TIPOS_RECORRENCIA.map((t) => ({ ...t, itens: doMes.filter((r) => r.natureza === t.valor) }));
  const abertas = doMes.filter((r) => !feita(r));
  const variaveisAbertas = abertas.filter((r) => r.natureza === "variavel");
  const lancadas = entradas.filter((e) => e.recorrencia_id === null);
  const mes = mesParam(competencia);
  // Não cobrada não conta no previsto: não havia nada a receber ou pagar dela no mês
  const contaveis = doMes.filter((r) => r.situacao !== "nao_cobrada");
  const aPagar = totaisAPagar(doMes);
  const pagas = doMes.filter((r) => r.situacao === "paga").length;
  const atrasadas = doMes.filter((r) => r.situacao === "atrasada");

  return (
    <>
      <SeletorMes caminho={caminho} competencia={competencia} />

      <div className="flex flex-wrap items-start justify-end gap-2">
        {receita && (
          <JanelaCadastro rotulo="Registrar entrada que já caiu" titulo="Registrar entrada"
            descricao="Dinheiro que já entrou e não estava cadastrado aqui (uma venda, um presente). Vai direto para Lançamentos.">
            <FormularioLancamento
              tipos={["receita"]}
              hoje={ctx.hoje}
              opcoes={{ contasPote: opcoesConta(contas), contasComLivre: [], categoriasDespesa: [], categoriasReceita: ctx.opcoes.categorias }}
            />
          </JanelaCadastro>
        )}
        <JanelaCadastro rotulo={receita ? "Nova conta a receber" : "Nova conta a pagar"}
          descricao={receita
            ? "O que vocês esperam receber: salário (fixa), comissão (variável) ou um freela combinado (avulsa)."
            : "O que vocês têm a pagar: aluguel (fixa), luz (variável) ou o IPVA (avulsa)."}>
          <FormularioRecorrencia
            tipo={tipo}
            categorias={ctx.opcoes.categorias}
            contas={ctx.opcoes.contas}
            cartoes={ctx.opcoes.cartoes}
            membros={ctx.opcoes.membros}
            usuarioId={ctx.usuarioId}
            mesPadrao={mes}
          />
        </JanelaCadastro>
      </div>

      {receita ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card titulo="Previsto × recebido · 6 meses">
            <ColunasDuplas
              meses={colunasResumo(meses, resumos, (r) => [r.entradas_previstas, r.renda])}
              series={["Previsto", "Recebido"]}
              vazio="Ainda não há entradas previstas nem recebidas nestes meses."
            />
            <p className="mt-2 text-xs text-zinc-500">Previsto: fixas e avulsas cadastradas. Recebido: tudo que entrou, também as variáveis e as lançadas à mão.</p>
          </Card>
          <Card titulo={`Entradas de ${nomeMes(competencia)}`}>
            <Linha rotulo="Previsto (fixas e avulsas)" valor={brl(soma(contaveis, (r) => r.valor_previsto))} />
            <Linha rotulo="Ainda falta receber" valor={brl(soma(abertas, (r) => r.valor_previsto))} destaque />
            <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-zinc-500">Quanto entrou</p>
            <Linha rotulo="Renda fixa" valor={brl(resumo?.renda_fixa)} />
            <Linha rotulo="Renda variável" valor={brl(resumo?.renda_variavel)} />
            <Linha rotulo="Avulsas" valor={brl(resumo?.renda_avulsa)} />
            <Linha rotulo="Total recebido" valor={brl(resumo?.renda)} destaque />
            {variaveisAbertas.length > 0 && (
              <p className="mt-2 text-xs text-zinc-500">
                {variaveisAbertas.length === 1 ? "1 renda variável ainda não entrou" : `${variaveisAbertas.length} rendas variáveis ainda não entraram`}.
                Ela{variaveisAbertas.length === 1 ? "" : "s"} só conta{variaveisAbertas.length === 1 ? "" : "m"} depois de recebida{variaveisAbertas.length === 1 ? "" : "s"}.
              </p>
            )}
          </Card>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card titulo="Previsto × pago · 6 meses">
            <ColunasDuplas
              meses={colunasAPagar(meses, valoresMeses)}
              series={["Previsto", "Pago"]}
              vazio="Ainda não há contas a pagar nestes meses."
            />
            <p className="mt-2 text-xs text-zinc-500">Só as contas cadastradas aqui. Compras no cartão ficam em Cartões.</p>
          </Card>
          <Card titulo={`Contas de ${nomeMes(competencia)}`}>
            <Linha rotulo="Previsto (variáveis pelo planejado)" valor={brl(aPagar.previsto)} />
            <Linha rotulo="Já pago" valor={brl(aPagar.pago)} />
            <Linha rotulo="Ainda falta pagar" valor={brl(aPagar.falta)} destaque />
            {contaveis.length > 0 && (
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {pagas} de {contaveis.length} {contaveis.length === 1 ? "conta paga" : "contas pagas"}
                {atrasadas.length > 0 && (
                  <span className="font-medium text-red-700 dark:text-red-400">
                    {" "}· {atrasadas.length} {atrasadas.length === 1 ? "atrasada" : "atrasadas"} ({brl(soma(atrasadas, (r) => r.valor_referencia))})
                  </span>
                )}
              </p>
            )}
            <p className="mb-1 mt-4 text-xs font-semibold uppercase tracking-wide text-zinc-500">No mês todo</p>
            <Linha rotulo="Faturas de cartão a pagar" valor={brl(resumo?.faturas_falta_pagar)} />
            <Linha rotulo="Ainda falta sair no mês" valor={brl(resumo?.falta_sair_mes)} destaque />
            <OQueE>{EXPLICACAO.faltaSair}</OQueE>
            {variaveisAbertas.some((r) => r.valor_previsto === null && r.ultimo_valor === null) && (
              <p className="mt-2 text-xs text-zinc-500">Conta variável sem valor planejado fica fora da estimativa até ser paga. Em Editar, informe o planejado.</p>
            )}
            {variaveisAbertas.some((r) => r.valor_previsto === null && r.ultimo_valor !== null) && (
              <p className="mt-2 text-xs text-zinc-500">Conta variável sem valor planejado entra pelo último valor pago. Em Editar, informe o planejado.</p>
            )}
          </Card>
        </div>
      )}

      {doMes.length === 0 ? (
        <Card>
          <p className="text-sm text-zinc-500">
            Nenhuma conta {receita ? "a receber" : "a pagar"} neste mês. Cadastre no botão {receita ? "Nova conta a receber" : "Nova conta a pagar"}.
          </p>
        </Card>
      ) : (
        grupos.filter((g) => g.itens.length > 0).map((g) => (
          <Card key={g.valor} titulo={`${g.grupo} (${g.itens.length}) · ${g.explica}`}>
            <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {g.itens.map((r) => <LinhaRecorrencia key={r.recorrencia_id} r={r} ctx={ctx} />)}
            </ul>
          </Card>
        ))
      )}

      {receita && lancadas.length > 0 && (
        <Card titulo={`Entradas lançadas à mão (${lancadas.length})`}>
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
          <p className="mt-3 text-xs text-zinc-500">
            Para editar ou excluir, use a aba <Link href={`/lancamentos?mes=${mes}&tipo=receita`} className="text-emerald-700 underline dark:text-emerald-400">Lançamentos</Link>.
          </p>
        </Card>
      )}

      {!receita && (
        <p className="text-xs text-zinc-500">
          Gasto que já aconteceu (um Pix no mercado) vai em <Link href={`/lancamentos?mes=${mes}`} className="text-emerald-700 underline dark:text-emerald-400">Lançamentos</Link>;
          compra no cartão, em <Link href={`/cartoes?mes=${mes}`} className="text-emerald-700 underline dark:text-emerald-400">Cartões</Link>.
        </p>
      )}
    </>
  );
}
