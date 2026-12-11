import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoExcluir } from "@/components/formularios";
import { FormularioPagamento } from "@/components/recorrencias";
import { ColunasDuplas } from "@/components/graficos";
import { Card, Carregando, Etiqueta, Expansivel, Linha } from "@/components/ui";
import { opcoesConta, type Opcao } from "@/lib/cadastros";
import { getCasa, getContas, getIndicadores, getMetas, getResumoMeses, getSaldoMetas, type Meta, type SaldoMeta } from "@/lib/dados";
import { brl, dataBR, hojeISO, mesAtual, nomeMes, num, pct, valorParaCampo } from "@/lib/format";
import { colunasResumo, ultimosMeses } from "@/lib/graficos-dados";
import { excluirMeta, movimentarMeta } from "./actions";
import { FormularioMeta } from "./formulario";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Metas" };

export default function PaginaMetas() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Metas e reservas</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const casa = await getCasa();
  const mes = mesAtual();
  const meses = ultimosMeses(mes);
  const [saldos, cadastros, contas, resumos, indicadores] = await Promise.all([
    getSaldoMetas(casa.id), getMetas(casa.id), getContas(casa.id), getResumoMeses(casa.id, meses), getIndicadores(casa.id, mes),
  ]);
  const hoje = hojeISO();
  const opcoes = opcoesConta(contas);
  const cadastro = new Map(cadastros.map((m) => [m.id, m]));
  const resumo = resumos.at(-1) ?? null;
  const faltaNoMes = Math.max(0, (num(resumo?.metas_planejadas) ?? 0) - (num(resumo?.guardado_metas) ?? 0));
  const totalGuardado = saldos.reduce((t, m) => t + (num(m.saldo) ?? 0), 0);
  const reservaMeses = num(indicadores?.reserva_meses);

  return (
    <>
      <JanelaCadastro rotulo="Nova meta">
        <FormularioMeta contas={opcoes} />
      </JanelaCadastro>

      <div className="grid gap-4 md:grid-cols-2">
        <Card titulo="Planejado × guardado · 6 meses">
          <ColunasDuplas
            meses={colunasResumo(meses, resumos, (r) => [r.metas_planejadas, r.guardado_metas])}
            series={["Planejado", "Guardado"]}
            vazio="Ainda não há nada guardado nem planejado para metas nestes meses."
          />
          <p className="mt-2 text-xs text-zinc-500">Guardado: o que entrou nas metas no mês menos os resgates.</p>
        </Card>
        <Card titulo={`Metas em ${nomeMes(mes)}`}>
          <Linha rotulo="Planejado no mês" valor={brl(resumo?.metas_planejadas)} />
          <Linha rotulo="Guardado no mês" valor={brl(resumo?.guardado_metas)} />
          <Linha rotulo="Falta guardar no mês" valor={brl(faltaNoMes)} destaque />
          <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            <Linha rotulo="Total guardado em metas" valor={brl(totalGuardado)} />
            <Linha rotulo="Reserva de emergência cobre"
              valor={reservaMeses === null ? "—" : `${reservaMeses.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${reservaMeses === 1 ? "mês" : "meses"}`} />
          </div>
          <p className="mt-2 text-xs text-zinc-500">A reserva é contada em meses do consumo essencial médio dos 3 meses anteriores.</p>
        </Card>
      </div>
      <Card titulo={`Metas e reservas (${saldos.length})`}>
        {saldos.length === 0 ? <p className="text-sm text-zinc-500">Nenhuma meta ainda. Comece pela reserva de emergência.</p> : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {saldos.map((m) => <ItemMeta key={m.id} m={m} cadastro={cadastro.get(m.id)} contas={opcoes} hoje={hoje} />)}
          </ul>
        )}
      </Card>

    </>
  );
}

function ItemMeta({ m, cadastro, contas, hoje }: { m: SaldoMeta; cadastro?: Meta; contas: Opcao[]; hoje: string }) {
  const progresso = Math.max(0, Math.min(100, num(m.pct) ?? 0));
  const temAlvo = m.valor_alvo !== null;
  const concluida = temAlvo && (num(m.falta) ?? 0) === 0;
  // Onde o dinheiro da meta fica (opcional): guardar leva para lá e resgatar traz de volta
  const ondeFica = cadastro?.conta_id ? contas.find((c) => c.valor === cadastro.conta_id)?.rotulo ?? null : null;
  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-col gap-1 text-sm">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {m.nome}
          {m.reserva_emergencia && <Etiqueta>Reserva de emergência</Etiqueta>}
          {concluida && <Etiqueta>Alvo atingido</Etiqueta>}
        </span>
        <span>
          Guardado <strong className="tabular-nums">{brl(m.saldo)}</strong>
          {temAlvo && <span className="text-zinc-500"> de {brl(m.valor_alvo)} · {pct(m.pct)} · falta {brl(m.falta)}</span>}
        </span>
        {temAlvo && (
          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar"
            aria-valuenow={progresso} aria-valuemin={0} aria-valuemax={100} aria-label={`${m.nome}: ${pct(m.pct)} do alvo`}>
            <div className="h-full rounded-full bg-emerald-700" style={{ width: `${progresso}%` }} />
          </div>
        )}
        {ondeFica && <span className="text-zinc-500">Fica em {ondeFica}</span>}
        <span className="text-zinc-600 dark:text-zinc-400">
          {m.data_alvo && <>Até {dataBR(m.data_alvo)} ({m.meses_restantes} {m.meses_restantes === 1 ? "mês" : "meses"})</>}
          {m.aporte_mensal_necessario !== null && <> · guardar <strong>{brl(m.aporte_mensal_necessario)}/mês</strong></>}
          {(num(m.media_aporte_3m) ?? 0) > 0 && <> · média dos últimos 3 meses {brl(m.media_aporte_3m)}</>}
          {m.previsao_conclusao && <> · nesse ritmo, termina em {nomeMes(m.previsao_conclusao)}</>}
        </span>
      </div>
      <div className="flex flex-wrap items-start gap-2">
        <Expansivel rotulo="Guardar" destaque>
          <FormularioPagamento
            acao={movimentarMeta.bind(null, m.id, "aporte_meta", `Guardar em ${m.nome}`)}
            tipo="despesa" forma="conta" descricao={`Guardar em ${m.nome}`}
            valorPadrao={m.aporte_mensal_necessario !== null ? valorParaCampo(m.aporte_mensal_necessario) : ""}
            dataPadrao={hoje} contaPadrao={null} contas={contas}
            dica={ondeFica
              ? `Guardar não é despesa: o dinheiro sai da conta escolhida e vai para ${ondeFica}. Se escolher ${ondeFica}, o saldo não muda e o valor só fica separado para a meta.`
              : "Guardar não é despesa: o saldo da conta não muda; o valor só fica separado para a meta e deixa de contar no Disponível para gastar."}
            botao="Guardar"
          />
        </Expansivel>
        {(num(m.saldo) ?? 0) > 0 && (
          <Expansivel rotulo="Resgatar">
            <FormularioPagamento
              acao={movimentarMeta.bind(null, m.id, "resgate_meta", `Resgate de ${m.nome}`)}
              tipo="receita" forma="conta" descricao={`Resgate de ${m.nome}`}
              valorPadrao="" dataPadrao={hoje} contaPadrao={null} contas={contas}
              dica={ondeFica
                ? `Resgatar não é receita: o dinheiro sai de ${ondeFica} e vai para a conta escolhida.`
                : "Resgatar não é receita: o valor volta a ficar livre para gastar."}
              botao="Resgatar"
            />
          </Expansivel>
        )}
        {cadastro && (
          <Expansivel rotulo="Editar">
            <FormularioMeta meta={cadastro} contas={contas} />
          </Expansivel>
        )}
        <BotaoExcluir acao={excluirMeta.bind(null, m.id)} confirmacao={`Excluir a meta "${m.nome}"?`} />
      </div>
    </li>
  );
}
