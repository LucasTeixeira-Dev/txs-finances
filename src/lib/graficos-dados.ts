import type { GastoCategoria, PrevistoMes, UsoPessoa } from "@/lib/dados";
import { nomeMes, num } from "@/lib/format";
import { agruparOutras, medidores, type MesColunas, type Medidor } from "@/lib/graficos";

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

/** Caixinhas (C23): gasto × disponível. */
export function medidoresPrevistos(previstos: PrevistoMes[]): Medidor[] {
  return medidores(previstos.map((p) => ({ nome: p.categoria, valor: num(p.gasto) ?? 0, limite: num(p.disponivel) ?? 0 })));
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

/** Renda × saídas por mês (C20). Saídas = tudo que saiu do pote no mês (renda − sobra). Sem a linha de total. */
export function colunasPeriodo(linhas: ResumoPeriodoLinha[]): MesColunas[] {
  return linhas
    .filter((l): l is ResumoPeriodoLinha & { competencia: string } => l.competencia !== null)
    .map((l) => {
      const renda = num(l.renda) ?? 0;
      return { rotulo: mesCurto(l.competencia), renda, saidas: Math.max(0, renda - (num(l.sobra) ?? 0)) };
    });
}
