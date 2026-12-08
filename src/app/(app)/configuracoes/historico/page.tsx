import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Botao, Card, Carregando, estiloEntrada } from "@/components/ui";
import { getCartoes, getCasa, getCategorias, getContas, getDividas, getHistorico, getMembros, getMetas } from "@/lib/dados";
import { competenciaDe, mesParam, nomeMes, somarMeses } from "@/lib/format";
import { descreverRegistro, intervaloDoMes, quando, TIPOS_HISTORICO, type ItemHistorico, type NomesHistorico } from "@/lib/historico";
import { SeletorMes } from "../../seletor-mes";

export const metadata: Metadata = { title: "Histórico · Configurações" };

const PASSO = 100;
const MAXIMO = 1000;

export default function PaginaHistorico({ searchParams }: PageProps<"/configuracoes/historico">) {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

const umValor = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function Conteudo({ searchParams }: { searchParams: PageProps<"/configuracoes/historico">["searchParams"] }) {
  await connection(); // o mês atual vale na hora da requisição (não no prerender)
  const params = await searchParams;
  const competencia = competenciaDe(params.mes);
  const casa = await getCasa();
  const membros = await getMembros(casa.id);

  const pessoa = membros.find((m) => m.usuario_id === umValor(params.pessoa))?.usuario_id ?? "";
  const tipo = TIPOS_HISTORICO.find((t) => t.valor === umValor(params.tipo));
  const limite = Math.min(MAXIMO, Math.max(PASSO, Math.floor(Number(umValor(params.limite)) / PASSO) * PASSO || PASSO));

  const [registros, contas, categorias, cartoes, dividas, metas] = await Promise.all([
    getHistorico(casa.id, intervaloDoMes(competencia, somarMeses(competencia, 1)), {
      usuarioId: pessoa || undefined,
      tabelas: tipo?.tabelas,
      limite,
    }),
    getContas(casa.id),
    getCategorias(casa.id),
    getCartoes(casa.id),
    getDividas(casa.id),
    getMetas(casa.id),
  ]);

  const nomes: NomesHistorico = {
    pessoas: new Map(membros.map((m) => [m.usuario_id, m.nome])),
    contas: new Map(contas.map((c) => [c.id, c.rotulo])),
    categorias: new Map(categorias.map((c) => [c.id, c.nome])),
    cartoes: new Map(cartoes.map((c) => [c.id, c.rotulo])),
    dividas: new Map(dividas.map((d) => [d.id, d.credor])),
    metas: new Map(metas.map((m) => [m.id, m.nome])),
  };
  const cor = new Map(membros.map((m) => [m.usuario_id, m.cor]));
  const temMais = registros.length > limite;
  const itens = registros.slice(0, limite)
    .map((r) => descreverRegistro(r, nomes))
    .filter((i): i is ItemHistorico => i !== null);

  const mes = mesParam(competencia);
  const filtros = `${pessoa ? `&pessoa=${pessoa}` : ""}${tipo ? `&tipo=${tipo.valor}` : ""}`;

  return (
    <>
      <SeletorMes caminho="/configuracoes/historico" competencia={competencia} />

      <Card titulo={`Histórico de alterações · ${nomeMes(competencia)}`}>
        <p className="mb-3 text-sm text-zinc-600 dark:text-zinc-400">
          Tudo o que foi criado, alterado, cancelado ou excluído, por quem e quando. O que o sistema faz sozinho fica de fora.
        </p>

        <form method="get" className="mb-4 flex flex-wrap items-end gap-3">
          <input type="hidden" name="mes" value={mes} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">Pessoa</span>
            <select name="pessoa" defaultValue={pessoa} className={estiloEntrada}>
              <option value="">Todas</option>
              {membros.map((m) => <option key={m.usuario_id} value={m.usuario_id}>{m.nome}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">Cadastro</span>
            <select name="tipo" defaultValue={tipo?.valor ?? ""} className={estiloEntrada}>
              <option value="">Todos</option>
              {TIPOS_HISTORICO.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
            </select>
          </label>
          <Botao type="submit" variante="secundario">Filtrar</Botao>
        </form>

        {itens.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhuma alteração {pessoa || tipo ? "com esse filtro " : ""}neste mês.</p>
        ) : (
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {itens.map((i) => (
              <li key={i.id} className="flex flex-col gap-1 py-3 text-sm">
                <p>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <span aria-hidden className="size-2.5 rounded-full bg-zinc-400"
                      style={i.usuarioId && cor.has(i.usuarioId) ? { backgroundColor: cor.get(i.usuarioId) } : undefined} />
                    {i.quem}
                  </span>{" "}
                  {i.frase}
                </p>
                <p className="text-xs text-zinc-500"><time dateTime={i.em}>{quando(i.em)}</time></p>
                {i.detalhes.length > 0 && (
                  <ul className="mt-1 flex flex-col gap-0.5 text-zinc-600 dark:text-zinc-400">
                    {i.detalhes.map((d) => <li key={d}>{d}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}

        {temMais && (
          <p className="mt-3">
            {limite < MAXIMO ? (
              <Link href={`/configuracoes/historico?mes=${mes}${filtros}&limite=${limite + PASSO}`} scroll={false}
                className="text-sm text-emerald-700 underline dark:text-emerald-400">
                Mostrar mais
              </Link>
            ) : (
              <span className="text-sm text-zinc-500">Mostrando as {MAXIMO} mais recentes. Use os filtros para achar as outras.</span>
            )}
          </p>
        )}
      </Card>
    </>
  );
}
