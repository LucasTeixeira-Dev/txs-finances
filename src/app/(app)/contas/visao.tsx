import { connection } from "next/server";
import Link from "next/link";
import { JanelaCadastro } from "@/components/janela";
import { carregarContexto, LinhaRecorrencia } from "@/components/linha-recorrencia";
import { FormularioRecorrencia } from "@/components/recorrencias";
import { Card, Etiqueta, Linha } from "@/components/ui";
import { opcoesConta, ROTULO_NATUREZA_RECEITA, TIPOS_RECORRENCIA } from "@/lib/cadastros";
import { getCasa, getContas, getEntradasMes, getRecorrenciasMes, getResumoMes, type RecorrenciaMes } from "@/lib/dados";
import { brl, competenciaDe, dataBR, mesParam, num } from "@/lib/format";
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
  const [recorrencias, resumo, ctx, contas, entradas] = await Promise.all([
    getRecorrenciasMes(casa.id, competencia),
    getResumoMes(casa.id, competencia),
    carregarContexto(casa.id, competencia, tipo),
    getContas(casa.id),
    receita ? getEntradasMes(casa.id, competencia) : Promise.resolve([]),
  ]);
  const doMes = recorrencias.filter((r) => r.tipo === tipo);
  const grupos = TIPOS_RECORRENCIA.map((t) => ({ ...t, itens: doMes.filter((r) => r.natureza === t.valor) }));
  const abertas = doMes.filter((r) => !feita(r));
  const variaveisAbertas = abertas.filter((r) => r.natureza === "variavel");
  const lancadas = entradas.filter((e) => e.recorrencia_id === null);
  const mes = mesParam(competencia);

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
        <div className="grid gap-4 sm:grid-cols-2">
          <Card titulo="A receber no mês">
            <Linha rotulo="Previsto (fixas e avulsas)" valor={brl(soma(doMes, (r) => r.valor_previsto))} />
            <Linha rotulo="Ainda falta receber" valor={brl(soma(abertas, (r) => r.valor_previsto))} destaque />
            {variaveisAbertas.length > 0 && (
              <p className="mt-2 text-xs text-zinc-500">
                {variaveisAbertas.length === 1 ? "1 renda variável ainda não entrou" : `${variaveisAbertas.length} rendas variáveis ainda não entraram`}.
                Ela{variaveisAbertas.length === 1 ? "" : "s"} só conta{variaveisAbertas.length === 1 ? "" : "m"} depois de recebida{variaveisAbertas.length === 1 ? "" : "s"}.
              </p>
            )}
          </Card>
          <Card titulo="Quanto entrou no mês">
            <Linha rotulo="Renda fixa" valor={brl(resumo?.renda_fixa)} />
            <Linha rotulo="Renda variável" valor={brl(resumo?.renda_variavel)} />
            <Linha rotulo="Avulsas" valor={brl(resumo?.renda_avulsa)} />
            <Linha rotulo="Total recebido" valor={brl(resumo?.renda)} destaque />
          </Card>
        </div>
      ) : (
        <Card titulo="A pagar no mês">
          <Linha rotulo="Previsto (variáveis pelo planejado)" valor={brl(soma(doMes, (r) => r.valor_referencia ?? r.valor_realizado))} />
          <Linha rotulo="Já pago" valor={brl(soma(doMes, (r) => r.valor_realizado))} />
          <Linha rotulo="Ainda falta pagar" valor={brl(soma(abertas, (r) => r.valor_referencia))} destaque />
          {variaveisAbertas.some((r) => r.valor_previsto === null && r.ultimo_valor === null) && (
            <p className="mt-2 text-xs text-zinc-500">Conta variável sem valor planejado fica fora da estimativa até ser paga. Em Editar, informe o planejado.</p>
          )}
          {variaveisAbertas.some((r) => r.valor_previsto === null && r.ultimo_valor !== null) && (
            <p className="mt-2 text-xs text-zinc-500">Conta variável sem valor planejado entra pelo último valor pago. Em Editar, informe o planejado.</p>
          )}
        </Card>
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
