import { connection } from "next/server";
import { Card, Linha } from "@/components/ui";
import { carregarContexto, LinhaRecorrencia } from "@/components/linha-recorrencia";
import { FormularioRecorrencia } from "@/components/recorrencias";
import { getCasa, getRecorrenciasMes, getResumoMes } from "@/lib/dados";
import { brl, competenciaDe, mesParam } from "@/lib/format";
import { SeletorMes } from "../seletor-mes";
import { JanelaCadastro } from "@/components/janela";

type Props = {
  natureza: "fixa" | "variavel";
  caminho: "/contas" | "/contas/mensais";
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** Visão do mês de uma sub-aba de Contas: totais (fn_resumo_mes), contas do mês (C14) e cadastro. */
export async function VisaoContas({ natureza, caminho, searchParams }: Props) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = competenciaDe((await searchParams).mes);
  const casa = await getCasa();
  const [recorrencias, resumo, ctx] = await Promise.all([
    getRecorrenciasMes(casa.id, competencia),
    getResumoMes(casa.id, competencia),
    carregarContexto(casa.id, competencia, "despesa"),
  ]);
  const doMes = recorrencias.filter((r) => r.tipo === "despesa" && r.natureza === natureza);
  const fixa = natureza === "fixa";

  return (
    <>
      <SeletorMes caminho={caminho} competencia={competencia} />

      <JanelaCadastro rotulo={fixa ? "Nova conta fixa" : "Nova conta mensal"}
        descricao={fixa
            ? "Valor fixo, se repete todo mês (aluguel, internet, assinaturas) até ser removida."
            : "Valor muda todo mês (luz, água, gás): aparece como lembrete e você digita o valor ao pagar."}>
        <FormularioRecorrencia
          tipo="despesa"
          natureza={natureza}
          categorias={ctx.opcoes.categorias}
          contas={ctx.opcoes.contas}
          cartoes={ctx.opcoes.cartoes}
          membros={ctx.opcoes.membros}
          usuarioId={ctx.usuarioId}
          mesPadrao={mesParam(competencia)}
        />
      </JanelaCadastro>

      <Card titulo="Resumo do mês">
        {fixa ? (
          <>
            <Linha rotulo="Contas fixas previstas" valor={brl(resumo?.fixas_previstas)} />
            <Linha rotulo="Ainda falta pagar" valor={brl(resumo?.fixas_pendentes)} destaque />
          </>
        ) : (
          <>
            <Linha rotulo="Contas mensais ainda não pagas" valor={String(resumo?.contas_mensais_pendentes ?? 0)} />
            <Linha rotulo="Estimativa pelo último valor pago" valor={brl(resumo?.contas_mensais_estimado)} destaque />
          </>
        )}
      </Card>

      <Card titulo={`${fixa ? "Contas fixas" : "Contas mensais"} do mês (${doMes.length})`}>
        {doMes.length === 0 ? (
          <p className="text-sm text-zinc-500">
            {fixa ? "Nenhuma conta fixa neste mês." : "Nenhuma conta mensal neste mês."} Cadastre no botão acima.
          </p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {doMes.map((r) => <LinhaRecorrencia key={r.recorrencia_id} r={r} ctx={ctx} />)}
          </ul>
        )}
      </Card>

    </>
  );
}
