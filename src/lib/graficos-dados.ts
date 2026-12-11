import type { GastoCategoria, RecorrenciaMes, ResumoMes, UsoPessoa } from "@/lib/dados";
import { nomeMes, num, somarMeses } from "@/lib/format";
import { agruparOutras, medidores, type ColunaDupla, type MesColunas, type Medidor } from "@/lib/graficos";

type Numero = number | string | null;

/** Linha de fn_resumo_periodo (C20): só os campos que o gráfico usa. */
export type ResumoPeriodoLinha = { competencia: string | null; renda: number | string | null; sobra: number | string | null };

/** "Dez 2026" → "Dez/26" (cabe embaixo de cada coluna no celular). */
export function mesCurto(competencia: string): string {
  const [nome, ano] = nomeMes(competencia).split(" ");
  return `${nome}/${ano.slice(2)}`;
}

/** Despesas por categoria (C22): gasto × planejado, maiores primeiro, no máximo 7 linhas. */
export function medidoresGastos(gastos: GastoCategoria[]): Medidor[] {
  const itens = gastos
    .map((g) => ({ nome: g.categoria, valor: num(g.total) ?? 0, limite: num(g.planejado) ?? 0 }))
    .filter((g) => g.valor > 0 || g.limite > 0)
    .sort((a, b) => b.valor - a.valor || b.limite - a.limite);
  return medidores(agruparOutras(itens, 7));
}


/**
 * Cartões por pessoa (C12b): soma de todos os cartões, na cor fixa de cada um, maior primeiro.
 * `comCompras`: no período (vários meses) a mesma compra parcelada contaria uma vez por mês, então fica de fora.
 */
export function medidoresCartoes(uso: UsoPessoa[], comCompras = true): Medidor[] {
  const porPessoa = new Map<string, { nome: string; valor: number; cor: string; compras: number }>();
  for (const u of uso) {
    const atual = porPessoa.get(u.responsavel_id) ?? { nome: u.nome, valor: 0, cor: u.cor, compras: 0 };
    atual.valor += num(u.valor) ?? 0;
    atual.compras += u.compras;
    porPessoa.set(u.responsavel_id, atual);
  }
  return medidores([...porPessoa.values()].sort((a, b) => b.valor - a.valor)
    .map((p) => ({ nome: p.nome, valor: p.valor, cor: p.cor, extra: comCompras ? `${p.compras} ${p.compras === 1 ? "compra" : "compras"}` : undefined })));
}

// ---------------------------------------------------------------- gráficos de 6 meses das telas

/** As `n` competências que terminam em `competencia`, da mais antiga para a mais nova. */
export function ultimosMeses(competencia: string, n = 6): string[] {
  return Array.from({ length: n }, (_, i) => somarMeses(competencia, i - (n - 1)));
}

/** Duas séries tiradas do resumo de cada mês (fn_resumo_mes); mês sem resumo vale zero. */
export function colunasResumo(
  competencias: string[],
  resumos: (ResumoMes | null)[],
  series: (r: ResumoMes) => [Numero, Numero],
): ColunaDupla[] {
  return competencias.map((c, i) => {
    const r = resumos[i];
    const [a, b] = r ? series(r) : [0, 0];
    return { rotulo: mesCurto(c), a: num(a) ?? 0, b: num(b) ?? 0 };
  });
}

/** O que a conta do mês precisa para os totais de A pagar (o mesmo cálculo no cartão do mês e no gráfico). */
export type ValoresConta = Pick<RecorrenciaMes, "situacao" | "valor_referencia" | "valor_realizado">;

/**
 * Totais das contas a pagar de um mês. Não cobrada fica fora: não havia nada a pagar dela no mês.
 * Previsto = valor de referência (fixa: o cadastrado; variável: planejado ou último pago); sem referência, o pago.
 */
export function totaisAPagar(contas: ValoresConta[]): { previsto: number; pago: number; falta: number } {
  let previsto = 0, pago = 0, falta = 0;
  for (const r of contas) {
    if (r.situacao === "nao_cobrada") continue;
    const referencia = num(r.valor_referencia);
    const realizado = num(r.valor_realizado);
    previsto += referencia ?? realizado ?? 0;
    pago += realizado ?? 0;
    if (r.situacao !== "paga" && r.situacao !== "recebida") falta += referencia ?? 0;
  }
  return { previsto, pago, falta };
}

/** Previsto × pago das contas a pagar, mês a mês. */
export function colunasAPagar(competencias: string[], meses: ValoresConta[][]): ColunaDupla[] {
  return competencias.map((c, i) => {
    const { previsto, pago } = totaisAPagar(meses[i] ?? []);
    return { rotulo: mesCurto(c), a: previsto, b: pago };
  });
}

/** Receitas × despesas lançadas à mão (Lançamentos), mês a mês. Só efetivados. */
export function colunasLancamentos(
  competencias: string[],
  lancamentos: { competencia: string; tipo: string; valor: Numero }[],
): ColunaDupla[] {
  const soma = (c: string, tipo: string) => lancamentos
    .filter((l) => l.competencia === c && l.tipo === tipo).reduce((t, l) => t + (num(l.valor) ?? 0), 0);
  return competencias.map((c) => ({ rotulo: mesCurto(c), a: soma(c, "receita"), b: soma(c, "despesa") }));
}

/** Renda × saídas por mês (C20). Saídas = tudo que saiu do pote no mês (renda − sobra). Sem a linha de total. */
export function colunasPeriodo(linhas: ResumoPeriodoLinha[]): MesColunas[] {
  return linhas
    .filter((l): l is ResumoPeriodoLinha & { competencia: string } => l.competencia !== null)
    .map((l) => {
      const renda = num(l.renda) ?? 0;
      return { rotulo: mesCurto(l.competencia), renda, saidas: Math.max(0, renda - (num(l.sobra) ?? 0)) };
    });
}
