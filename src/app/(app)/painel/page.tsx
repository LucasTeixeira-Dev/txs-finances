import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { ListaAvisos } from "@/components/avisos";
import { ColunasMeses } from "@/components/graficos";
import { Card, Carregando, OQueE } from "@/components/ui";
import { opcoesConta } from "@/lib/cadastros";
import { EXPLICACAO } from "@/lib/explicacoes";
import { getAvisos, getCasa, getContas, getPosicao, getPrimeirosPassos, getResumoPeriodo } from "@/lib/dados";
import { colunasPeriodo } from "@/lib/graficos-dados";
import { brl, hojeISO, mesAtual, num, somarMeses } from "@/lib/format";
import { PASSOS, passoFeito, progresso } from "@/lib/primeiros-passos";
import { ocultarPrimeirosPassos } from "../primeiros-passos/actions";

export const metadata: Metadata = { title: "Início" };

/**
 * Início enxuto: o que pede ação (Para confirmar, avisos, primeiros passos), os dois números de hoje
 * (saldo em contas e disponível para gastar) e renda × saídas dos últimos 6 meses.
 * O detalhe de cada parte fica na sua tela (A receber, A pagar, Cartões, Dívidas, Metas, Planejamento).
 */
export default function PaginaPainel() {
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Início</h1>
      <Suspense fallback={<Carregando texto="Calculando…" />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const competencia = mesAtual();
  const casa = await getCasa();
  const hoje = hojeISO();
  const [posicao, passos, periodo, avisos, contas] = await Promise.all([
    getPosicao(casa.id),
    getPrimeirosPassos(casa.id),
    getResumoPeriodo(casa.id, somarMeses(competencia, -5), competencia),
    getAvisos(casa.id, hoje),
    getContas(casa.id),
  ]);

  const acoes = { hoje, contas: opcoesConta(contas) };
  const paraConfirmar = avisos.filter((a) => a.confirmacao && a.dias <= 0);
  const outrosAvisos = avisos.filter((a) => !paraConfirmar.includes(a));

  // RF05 · primeiros passos: some quando tudo está feito ou quando alguém escolhe "Não mostrar mais"
  const { feitos, total, proximo } = progresso(passos.contagens);
  const mostrarPassos = proximo !== null && !passos.ocultosEm;

  return (
    <>
      {/* Venceu ou vence hoje e dá para confirmar (conta a pagar ou parcela de dívida): "Para confirmar", no topo e completo. */}
      {paraConfirmar.length > 0 && (
        <Card titulo={`Para confirmar (${paraConfirmar.length})`}>
          <p className="mb-1 text-sm text-zinc-600 dark:text-zinc-400">Venceu ou vence hoje. Já pagou? Confirme. Não veio? Toque em Não confirmar.</p>
          <ListaAvisos avisos={paraConfirmar} acoes={acoes} />
        </Card>
      )}
      {outrosAvisos.length > 0 && (
        <Card titulo={`Avisos de vencimento (${outrosAvisos.length})`}>
          <ListaAvisos avisos={outrosAvisos.slice(0, 5)} acoes={acoes} />
          {outrosAvisos.length > 5 && (
            <Link href="/avisos" className="mt-2 inline-block text-sm text-emerald-700 underline dark:text-emerald-400">
              Ver todos os {outrosAvisos.length} avisos →
            </Link>
          )}
        </Card>
      )}

      {mostrarPassos && (
        <Card titulo={`Primeiros passos · ${feitos} de ${total}`}>
          <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
            Tudo é cadastrado por vocês. Pule o que não se aplica e volte quando quiser.
          </p>
          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            {PASSOS.map((p, i) => {
              const ok = passoFeito(p.chave, passos.contagens);
              return (
                <li key={p.chave} className="flex items-center gap-2">
                  <span aria-hidden>{ok ? "✓" : "○"}</span>
                  {ok ? (
                    <span className="text-zinc-500 line-through">{p.rotulo}</span>
                  ) : (
                    <Link href={`/primeiros-passos?passo=${i + 1}`} className="text-emerald-700 underline dark:text-emerald-400">{p.rotulo}</Link>
                  )}
                  <span className="sr-only">{ok ? "(feito)" : "(pendente)"}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Link href={`/primeiros-passos?passo=${proximo}`}
              className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800">
              Continuar de onde parei
            </Link>
            <form action={ocultarPrimeirosPassos.bind(null, true)}>
              <button type="submit" className="text-sm text-zinc-600 underline hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100">
                Não mostrar mais
              </button>
            </form>
          </div>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Destaque rotulo="Saldo em contas" valor={brl(posicao?.saldo_contas)}
          negativo={(num(posicao?.saldo_contas) ?? 0) < 0} ajuda={EXPLICACAO.saldoContas} />
        <Destaque rotulo="Disponível para gastar até o fim do mês" valor={brl(posicao?.disponivel_para_gastar)}
          negativo={(num(posicao?.disponivel_para_gastar) ?? 0) < 0} ajuda={EXPLICACAO.disponivel} />
      </div>

      <Card titulo="Renda × saídas · últimos 6 meses">
        <ColunasMeses meses={colunasPeriodo(periodo)} />
        <p className="mt-3 text-xs text-zinc-500">
          O detalhe de cada parte fica na sua tela: <Atalho href="/contas">A receber</Atalho>, <Atalho href="/contas/pagar">A pagar</Atalho>,{" "}
          <Atalho href="/cartoes">Cartões</Atalho>, <Atalho href="/dividas">Dívidas</Atalho>, <Atalho href="/metas">Metas</Atalho> e{" "}
          <Atalho href="/planejamento">Planejamento</Atalho>.
        </p>
      </Card>
    </>
  );
}

function Atalho({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-emerald-700 underline dark:text-emerald-400">{children}</Link>;
}

function Destaque({ rotulo, valor, negativo = false, ajuda }: { rotulo: string; valor: string; negativo?: boolean; ajuda?: string }) {
  return (
    <Card>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">{rotulo}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums ${negativo ? "text-red-700 dark:text-red-400" : ""}`}>{valor}</p>
      {ajuda && <OQueE>{ajuda}</OQueE>}
    </Card>
  );
}
