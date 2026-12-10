import "server-only";
import { createClient } from "@/lib/supabase/server";
import { ROTULO_FATURA, ROTULO_ORCAMENTO } from "@/lib/cadastros";
import type { GastoCategoria, UsoPessoa } from "@/lib/dados";
import { somarMeses } from "@/lib/format";
import { emLotes } from "@/lib/lotes";
import { desenharColunas, desenharMedidores, type Desenho } from "@/lib/graficos";
import { colunasPeriodo, medidoresCartoes, medidoresGastos, type ResumoPeriodoLinha } from "@/lib/graficos-dados";

/**
 * Monta as seções da exportação (RF23–RF25) a partir das MESMAS funções do banco usadas no app
 * (C20, C21, C07, C08, C09, C10, C12b, C16, C18). Aqui não se calcula nada: só organiza em tabelas.
 */

export const FILTROS = [
  { id: "resumo", rotulo: "Resumo completo", descricao: "Resumo de cada mês, total e indicadores" },
  { id: "entradas", rotulo: "Entradas", descricao: "Receitas fixas, variáveis e avulsas" },
  { id: "saidas", rotulo: "Saídas", descricao: "Despesas na conta e parcelas de cartão (com quem usou)" },
  { id: "cartoes", rotulo: "Cartões", descricao: "Faturas do período, limite e uso por pessoa" },
  { id: "dividas", rotulo: "Dívidas", descricao: "Pagamentos no período e posição de cada dívida" },
  { id: "investimentos", rotulo: "Investimentos", descricao: "Metas e contas de investimento" },
  { id: "livre", rotulo: "Dinheiro livre", descricao: "Transferências para as contas livres" },
  { id: "orcamento", rotulo: "Planejamento", descricao: "Planejado × realizado de cada mês" },
  { id: "graficos", rotulo: "Gráficos", descricao: "Renda × saídas por mês, despesas por categoria e cartões por pessoa" },
] as const;

export type Filtro = (typeof FILTROS)[number]["id"];
export const MAX_MESES = 24;

export type TipoColuna = "texto" | "moeda" | "data" | "mes" | "pct" | "inteiro" | "decimal";
export type Coluna = { chave: string; rotulo: string; tipo: TipoColuna; largura?: number };
export type Linha = Record<string, string | number | null>;
export type Tabela = {
  subtitulo?: string;
  colunas: Coluna[];
  linhas: Linha[];
  /** coluna com a cor fixa de quem usou o cartão (o texto do nome é pintado com ela) */
  colunaCor?: string;
  /** linhas de total (ex.: TOTAL do resumo) aparecem em negrito */
  chaveTotal?: string;
};
/** graficos: desenhos vetoriais (no pdf, desenhados na página; no xlsx, imagens na aba) */
export type Secao = { id: Filtro; titulo: string; tabelas: Tabela[]; graficos?: Desenho[] };

type Movimento = {
  grupo: string; competencia: string; data: string; descricao: string; categoria: string | null; conta: string | null;
  cartao: string | null; parcela: string | null; responsavel: string | null; cor: string | null; valor: number | string;
};

const n = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));

const COLUNAS_MOVIMENTO: Coluna[] = [
  { chave: "data", rotulo: "Data", tipo: "data", largura: 12 },
  { chave: "competencia", rotulo: "Mês", tipo: "mes", largura: 10 },
  { chave: "descricao", rotulo: "Descrição", tipo: "texto", largura: 32 },
  { chave: "categoria", rotulo: "Categoria", tipo: "texto", largura: 20 },
  { chave: "conta", rotulo: "Conta", tipo: "texto", largura: 18 },
  { chave: "valor", rotulo: "Valor", tipo: "moeda", largura: 14 },
];

function movimentos(lista: Movimento[], grupo: string): Linha[] {
  return lista.filter((m) => m.grupo === grupo).map((m) => ({
    data: m.data, competencia: m.competencia, descricao: m.descricao, categoria: m.categoria, conta: m.conta,
    cartao: m.cartao, parcela: m.parcela, responsavel: m.responsavel, cor: m.cor, valor: n(m.valor),
  }));
}

/** Consultas por mês, 4 por vez: o banco do plano grátis cancela o que passa de 8 s, e 24 meses × 3 funções juntas travavam. */
const LOTE = 4;

/** Meses do período, do inicial ao final ("AAAA-MM-01"). */
export function mesesDoPeriodo(de: string, ate: string): string[] {
  const meses: string[] = [];
  for (let m = de; m <= ate && meses.length < MAX_MESES; m = somarMeses(m, 1)) meses.push(m);
  return meses;
}

export async function montarExportacao(casaId: string, de: string, ate: string, filtros: Filtro[]): Promise<Secao[]> {
  const supabase = await createClient();
  const quer = (f: Filtro) => filtros.includes(f);
  const meses = mesesDoPeriodo(de, ate);
  const erro = (o: { error: unknown }) => { if (o.error) throw new Error("Não foi possível montar a exportação."); };

  const precisaMov = filtros.some((f) => ["entradas", "saidas", "dividas", "investimentos", "livre"].includes(f));
  const mov = precisaMov ? await supabase.rpc("fn_movimentos_periodo", { p_casa: casaId, p_de: de, p_ate: ate }) : null;
  if (mov) erro(mov);
  const lista = (mov?.data ?? []) as Movimento[];
  const secoes: Secao[] = [];

  if (quer("resumo")) {
    const resumo = await supabase.rpc("fn_resumo_periodo", { p_casa: casaId, p_de: de, p_ate: ate });
    const indicadores = await emLotes(meses, LOTE, (m) => supabase.rpc("fn_indicadores", { p_casa: casaId, p_mes: m }));
    erro(resumo); indicadores.forEach(erro);
    const linhas = ((resumo.data ?? []) as Record<string, unknown>[])
      .sort((a, b) => (a.competencia === null ? 1 : b.competencia === null ? -1 : String(a.competencia).localeCompare(String(b.competencia))))
      .map((r) => ({
        competencia: r.competencia === null ? "TOTAL" : String(r.competencia),
        renda: n(r.renda), consumo_conta: n(r.consumo_conta), consumo_cartao: n(r.consumo_cartao), consumo: n(r.consumo),
        dividas_pagas: n(r.dividas_pagas), guardado_metas: n(r.guardado_metas), investido: n(r.investido),
        dinheiro_livre: n(r.dinheiro_livre), sobra: n(r.sobra), faturas_do_mes: n(r.faturas_do_mes), sobra_caixa: n(r.sobra_caixa),
      }));
    const ind = indicadores.flatMap((i) => (i.data ?? []) as Record<string, unknown>[]).map((r) => ({
      competencia: String(r.competencia), taxa_poupanca: n(r.taxa_poupanca), taxa_amortizacao: n(r.taxa_amortizacao),
      comprometimento_credito: n(r.comprometimento_credito), comprometimento_fixas: n(r.comprometimento_fixas),
      pct_essencial: n(r.pct_essencial), reserva_meses: n(r.reserva_meses),
    }));
    secoes.push({
      id: "resumo", titulo: "Resumo completo",
      tabelas: [
        {
          subtitulo: "Resumo de cada mês", chaveTotal: "competencia", linhas,
          colunas: [
            { chave: "competencia", rotulo: "Mês", tipo: "mes", largura: 10 },
            { chave: "renda", rotulo: "Renda", tipo: "moeda" },
            { chave: "consumo_conta", rotulo: "Consumo conta", tipo: "moeda" },
            { chave: "consumo_cartao", rotulo: "Consumo cartão", tipo: "moeda" },
            { chave: "consumo", rotulo: "Consumo total", tipo: "moeda" },
            { chave: "dividas_pagas", rotulo: "Dívidas pagas", tipo: "moeda" },
            { chave: "guardado_metas", rotulo: "Guardado em metas", tipo: "moeda" },
            { chave: "investido", rotulo: "Investido", tipo: "moeda" },
            { chave: "dinheiro_livre", rotulo: "Dinheiro livre", tipo: "moeda" },
            { chave: "sobra", rotulo: "Sobra", tipo: "moeda" },
            { chave: "faturas_do_mes", rotulo: "Faturas do mês", tipo: "moeda" },
            { chave: "sobra_caixa", rotulo: "Sobra de caixa", tipo: "moeda" },
          ],
        },
        {
          subtitulo: "Indicadores", linhas: ind,
          colunas: [
            { chave: "competencia", rotulo: "Mês", tipo: "mes", largura: 10 },
            { chave: "taxa_poupanca", rotulo: "Taxa de poupança", tipo: "pct" },
            { chave: "taxa_amortizacao", rotulo: "Amortização de dívidas", tipo: "pct" },
            { chave: "comprometimento_credito", rotulo: "Renda no cartão", tipo: "pct" },
            { chave: "comprometimento_fixas", rotulo: "Renda em contas fixas", tipo: "pct" },
            { chave: "pct_essencial", rotulo: "Consumo essencial", tipo: "pct" },
            { chave: "reserva_meses", rotulo: "Reserva (meses)", tipo: "decimal" },
          ],
        },
      ],
    });
  }

  if (quer("entradas")) {
    secoes.push({ id: "entradas", titulo: "Entradas", tabelas: [{ colunas: COLUNAS_MOVIMENTO, linhas: movimentos(lista, "entrada") }] });
  }

  if (quer("saidas")) {
    secoes.push({
      id: "saidas", titulo: "Saídas",
      tabelas: [{
        colunaCor: "responsavel",
        linhas: movimentos(lista, "saida"),
        colunas: [
          ...COLUNAS_MOVIMENTO.slice(0, 5),
          { chave: "cartao", rotulo: "Cartão", tipo: "texto", largura: 14 },
          { chave: "parcela", rotulo: "Parcela", tipo: "texto", largura: 8 },
          { chave: "responsavel", rotulo: "Quem usou", tipo: "texto", largura: 14 },
          COLUNAS_MOVIMENTO[5],
        ],
      }],
    });
  }

  if (quer("cartoes")) {
    const [faturas, limites, uso] = await Promise.all([
      supabase.from("vw_faturas").select("cartao, competencia, data_vencimento, previsto, valor_informado, pago, falta_pagar, situacao")
        .eq("casa_id", casaId).gte("competencia", de).lte("competencia", ate).order("competencia").order("cartao"),
      supabase.from("vw_limite_cartoes").select("nome, limite, usado, disponivel, pct_usado").eq("casa_id", casaId).order("nome"),
      supabase.from("vw_cartao_pessoa").select("competencia, cartao, nome, cor, valor, compras")
        .eq("casa_id", casaId).gte("competencia", de).lte("competencia", ate).order("competencia").order("cartao"),
    ]);
    erro(faturas); erro(limites); erro(uso);
    secoes.push({
      id: "cartoes", titulo: "Cartões",
      tabelas: [
        {
          subtitulo: "Faturas do período",
          linhas: (faturas.data ?? []).map((f) => ({
            competencia: f.competencia, cartao: f.cartao, data_vencimento: f.data_vencimento, previsto: n(f.previsto),
            valor_informado: n(f.valor_informado), pago: n(f.pago), falta_pagar: n(f.falta_pagar),
            situacao: ROTULO_FATURA[f.situacao as keyof typeof ROTULO_FATURA] ?? f.situacao,
          })),
          colunas: [
            { chave: "competencia", rotulo: "Mês", tipo: "mes", largura: 10 },
            { chave: "cartao", rotulo: "Cartão", tipo: "texto", largura: 16 },
            { chave: "data_vencimento", rotulo: "Vencimento", tipo: "data", largura: 12 },
            { chave: "previsto", rotulo: "Previsto", tipo: "moeda" },
            { chave: "valor_informado", rotulo: "Fatura do banco", tipo: "moeda" },
            { chave: "pago", rotulo: "Pago", tipo: "moeda" },
            { chave: "falta_pagar", rotulo: "Falta pagar", tipo: "moeda" },
            { chave: "situacao", rotulo: "Situação", tipo: "texto", largura: 14 },
          ],
        },
        {
          subtitulo: "Limite atual",
          linhas: (limites.data ?? []).map((l) => ({ nome: l.nome, limite: n(l.limite), usado: n(l.usado), disponivel: n(l.disponivel), pct_usado: n(l.pct_usado) })),
          colunas: [
            { chave: "nome", rotulo: "Cartão", tipo: "texto", largura: 16 },
            { chave: "limite", rotulo: "Limite", tipo: "moeda" },
            { chave: "usado", rotulo: "Usado", tipo: "moeda" },
            { chave: "disponivel", rotulo: "Disponível", tipo: "moeda" },
            { chave: "pct_usado", rotulo: "% usado", tipo: "pct" },
          ],
        },
        {
          subtitulo: "Uso por pessoa", colunaCor: "nome",
          linhas: (uso.data ?? []).map((u) => ({ competencia: u.competencia, cartao: u.cartao, nome: u.nome, cor: u.cor, compras: u.compras, valor: n(u.valor) })),
          colunas: [
            { chave: "competencia", rotulo: "Mês", tipo: "mes", largura: 10 },
            { chave: "cartao", rotulo: "Cartão", tipo: "texto", largura: 16 },
            { chave: "nome", rotulo: "Quem usou", tipo: "texto", largura: 14 },
            { chave: "compras", rotulo: "Compras", tipo: "inteiro" },
            { chave: "valor", rotulo: "Valor", tipo: "moeda" },
          ],
        },
      ],
    });
  }

  if (quer("dividas")) {
    const posicao = await supabase.from("vw_saldo_dividas")
      .select("credor, valor_original, valor_acordo, economia, acrescimos, total_pago, saldo, pct_quitado, parcela_combinada, num_parcelas, parcelas_pagas, parcelas_faltam")
      .eq("casa_id", casaId).order("credor");
    erro(posicao);
    secoes.push({
      id: "dividas", titulo: "Dívidas",
      tabelas: [
        { subtitulo: "Pagamentos no período", colunas: COLUNAS_MOVIMENTO.filter((c) => c.chave !== "categoria"), linhas: movimentos(lista, "divida") },
        {
          subtitulo: "Posição atual",
          linhas: (posicao.data ?? []).map((d) => ({
            credor: d.credor, valor_original: n(d.valor_original), valor_acordo: n(d.valor_acordo), economia: n(d.economia),
            acrescimos: n(d.acrescimos), total_pago: n(d.total_pago), saldo: n(d.saldo), pct_quitado: n(d.pct_quitado),
            parcela_combinada: n(d.parcela_combinada), num_parcelas: d.num_parcelas, parcelas_pagas: d.parcelas_pagas, parcelas_faltam: d.parcelas_faltam,
          })),
          colunas: [
            { chave: "credor", rotulo: "Credor", tipo: "texto", largura: 20 },
            { chave: "valor_original", rotulo: "Original", tipo: "moeda" },
            { chave: "valor_acordo", rotulo: "Acordo", tipo: "moeda" },
            { chave: "economia", rotulo: "Economia", tipo: "moeda" },
            { chave: "acrescimos", rotulo: "Acréscimos", tipo: "moeda" },
            { chave: "total_pago", rotulo: "Total pago", tipo: "moeda" },
            { chave: "saldo", rotulo: "Saldo", tipo: "moeda" },
            { chave: "pct_quitado", rotulo: "% quitado", tipo: "pct" },
            { chave: "parcela_combinada", rotulo: "Parcela", tipo: "moeda" },
            { chave: "num_parcelas", rotulo: "Parcelas", tipo: "inteiro" },
            { chave: "parcelas_pagas", rotulo: "Pagas", tipo: "inteiro" },
            { chave: "parcelas_faltam", rotulo: "Faltam", tipo: "inteiro" },
          ],
        },
      ],
    });
  }

  if (quer("investimentos")) {
    const metas = await supabase.from("vw_saldo_metas")
      .select("nome, valor_alvo, saldo, pct, falta, data_alvo, aporte_mensal_necessario").eq("casa_id", casaId).order("nome");
    erro(metas);
    secoes.push({
      id: "investimentos", titulo: "Investimentos",
      tabelas: [
        { subtitulo: "Aportes, resgates e aplicações no período", colunas: COLUNAS_MOVIMENTO, linhas: movimentos(lista, "investimento") },
        {
          subtitulo: "Metas",
          linhas: (metas.data ?? []).map((m) => ({
            nome: m.nome, valor_alvo: n(m.valor_alvo), saldo: n(m.saldo), pct: n(m.pct), falta: n(m.falta),
            data_alvo: m.data_alvo, aporte_mensal_necessario: n(m.aporte_mensal_necessario),
          })),
          colunas: [
            { chave: "nome", rotulo: "Meta", tipo: "texto", largura: 22 },
            { chave: "valor_alvo", rotulo: "Alvo", tipo: "moeda" },
            { chave: "saldo", rotulo: "Guardado", tipo: "moeda" },
            { chave: "pct", rotulo: "%", tipo: "pct" },
            { chave: "falta", rotulo: "Falta", tipo: "moeda" },
            { chave: "data_alvo", rotulo: "Data-alvo", tipo: "data", largura: 12 },
            { chave: "aporte_mensal_necessario", rotulo: "Guardar por mês", tipo: "moeda" },
          ],
        },
      ],
    });
  }

  if (quer("livre")) {
    secoes.push({ id: "livre", titulo: "Dinheiro livre", tabelas: [{ colunas: COLUNAS_MOVIMENTO.filter((c) => c.chave !== "categoria"), linhas: movimentos(lista, "livre") }] });
  }

  if (quer("orcamento")) {
    const porMes = await emLotes(meses, LOTE, (m) => supabase.rpc("fn_orcamento_mes", { p_casa: casaId, p_mes: m }).then((r) => ({ m, r })));
    porMes.forEach(({ r }) => erro(r));
    const BLOCO: Record<string, string> = { receitas: "Receitas", consumo: "Consumo", dividas: "Dívidas", metas: "Metas", livre: "Dinheiro livre" };
    secoes.push({
      id: "orcamento", titulo: "Planejamento",
      tabelas: [{
        colunas: [
          { chave: "competencia", rotulo: "Mês", tipo: "mes", largura: 10 },
          { chave: "bloco", rotulo: "Bloco", tipo: "texto", largura: 14 },
          { chave: "nome", rotulo: "Item", tipo: "texto", largura: 22 },
          { chave: "planejado", rotulo: "Planejado", tipo: "moeda" },
          { chave: "realizado", rotulo: "Realizado", tipo: "moeda" },
          { chave: "diferenca", rotulo: "Diferença", tipo: "moeda" },
          { chave: "pct", rotulo: "% usado", tipo: "pct" },
          { chave: "situacao", rotulo: "Situação", tipo: "texto", largura: 16 },
        ],
        linhas: porMes.flatMap(({ m, r }) => ((r.data ?? []) as Record<string, unknown>[]).map((o) => ({
          competencia: m, bloco: BLOCO[String(o.bloco)] ?? String(o.bloco), nome: String(o.nome), planejado: n(o.planejado),
          realizado: n(o.realizado), diferenca: n(o.diferenca), pct: n(o.pct),
          situacao: ROTULO_ORCAMENTO[o.situacao as keyof typeof ROTULO_ORCAMENTO] ?? String(o.situacao),
        }))),
      }],
    });
  }

  if (quer("graficos")) secoes.push(await secaoGraficos(supabase, casaId, de, ate, meses));

  return secoes;
}

/** Gráficos do período: as mesmas funções do Painel, somadas no período. */
async function secaoGraficos(supabase: Awaited<ReturnType<typeof createClient>>, casaId: string, de: string, ate: string, meses: string[]): Promise<Secao> {
  const [resumo, uso] = await Promise.all([
    supabase.rpc("fn_resumo_periodo", { p_casa: casaId, p_de: de, p_ate: ate }),
    supabase.from("vw_cartao_pessoa").select("cartao_id, cartao, responsavel_id, nome, cor, valor, compras")
      .eq("casa_id", casaId).gte("competencia", de).lte("competencia", ate),
  ]);
  const gastosMes = await emLotes(meses, LOTE, (m) => supabase.rpc("fn_gastos_mes", { p_casa: casaId, p_mes: m }));
  if (resumo.error || uso.error || gastosMes.some((g) => g.error)) throw new Error("Não foi possível montar os gráficos.");

  // Despesas por categoria somadas no período (gasto e planejado de cada mês)
  const porCategoria = new Map<string, { categoria: string; total: number; planejado: number }>();
  for (const g of gastosMes.flatMap((r) => (r.data ?? []) as GastoCategoria[])) {
    const atual = porCategoria.get(g.categoria) ?? { categoria: g.categoria, total: 0, planejado: 0 };
    atual.total += n(g.total) ?? 0;
    atual.planejado += n(g.planejado) ?? 0;
    porCategoria.set(g.categoria, atual);
  }
  const gastos = [...porCategoria.values()] as unknown as GastoCategoria[];

  const colunas = colunasPeriodo((resumo.data ?? []) as ResumoPeriodoLinha[]);
  const um = de === ate;
  const graficos: Desenho[] = [
    desenharColunas("Renda × saídas por mês", colunas),
    desenharMedidores(`Despesas por categoria · gasto × planejado${um ? "" : " (soma do período)"}`, medidoresGastos(gastos)),
    desenharMedidores(`Cartões por pessoa${um ? "" : " (soma do período)"}`, medidoresCartoes((uso.data ?? []) as UsoPessoa[], um)),
  ];

  return {
    id: "graficos", titulo: "Gráficos", graficos,
    tabelas: [{
      subtitulo: "Os números dos gráficos: renda × saídas por mês",
      linhas: colunas.map((c) => ({ mes: c.rotulo, renda: c.renda, saidas: c.saidas, sobra: c.renda - c.saidas })),
      colunas: [
        { chave: "mes", rotulo: "Mês", tipo: "texto", largura: 10 },
        { chave: "renda", rotulo: "Renda", tipo: "moeda" },
        { chave: "saidas", rotulo: "Saídas", tipo: "moeda" },
        { chave: "sobra", rotulo: "Sobra", tipo: "moeda" },
      ],
    }],
  };
}
