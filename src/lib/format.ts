/**
 * Formatação e datas no padrão brasileiro.
 * O app NÃO recalcula nada: os números vêm prontos das funções do banco (fn_*).
 * Aqui só formatamos para exibir.
 */

export const FUSO = "America/Sao_Paulo";

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const pctFmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];

/** numeric do Postgres pode chegar como number ou string. */
export function num(valor: number | string | null | undefined): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const n = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(n) ? n : null;
}

/** R$ 1.234,56 · vazio vira "—" (divisão por zero, sem dado). */
export function brl(valor: number | string | null | undefined): string {
  const n = num(valor);
  return n === null ? "—" : brlFmt.format(n);
}

/** 12,3% · vazio vira "—". O banco já entrega o percentual (ex.: 12.3). */
export function pct(valor: number | string | null | undefined): string {
  const n = num(valor);
  return n === null ? "—" : `${pctFmt.format(n)}%`;
}

const campoFmt = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/**
 * Lê o valor digitado num campo: "1.234,56", "R$ 1234,56", "-50" ou "1234.56".
 * Ponto sozinho em grupos de 3 ("1.234") é milhar. Inválido ou vazio → null.
 */
export function lerValorBR(texto: string | null | undefined): number | null {
  const t = (texto ?? "").replace(/R\$|\s/g, "");
  if (!t) return null;
  let normal: string;
  if (t.includes(",")) normal = t.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) normal = t.replace(/\./g, "");
  else normal = t;
  if (!/^-?\d+(\.\d{1,2})?$/.test(normal)) return null;
  return Number(normal);
}

/** Número do banco → texto para preencher um campo de valor ("1.234,50"). Vazio → "". */
export function valorParaCampo(valor: number | string | null | undefined): string {
  const n = num(valor);
  return n === null ? "" : campoFmt.format(n);
}

/** "2026-12-15" → "15/12/2026" (sem conversão de fuso: é uma data, não um instante). */
export function dataBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const [a, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${a}`;
}

/** Hoje no fuso de São Paulo, como "AAAA-MM-DD". */
export function hojeISO(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO }).format(agora);
}

/** Competência (1º dia do mês) do mês atual em São Paulo. */
export function mesAtual(agora: Date = new Date()): string {
  return `${hojeISO(agora).slice(0, 7)}-01`;
}

/**
 * Lê ?mes=AAAA-MM (ou AAAA-MM-DD) e devolve a competência "AAAA-MM-01".
 * Valor inválido ou ausente → mês atual.
 */
export function competenciaDe(param: string | string[] | undefined, agora: Date = new Date()): string {
  const v = Array.isArray(param) ? param[0] : param;
  const m = v?.match(/^(\d{4})-(0[1-9]|1[0-2])(?:-\d{2})?$/);
  return m ? `${m[1]}-${m[2]}-01` : mesAtual(agora);
}

/** Soma (ou subtrai) meses de uma competência. */
export function somarMeses(competencia: string, meses: number): string {
  const [a, m] = competencia.split("-").map(Number);
  const total = a * 12 + (m - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-01`;
}

/** "2026-12-01" → "Dez 2026" */
/** Divide de..ate (competências "AAAA-MM-01") em blocos de até `max` meses, na ordem. */
export function blocosDeMeses(de: string, ate: string, max: number): { de: string; ate: string }[] {
  const blocos: { de: string; ate: string }[] = [];
  for (let inicio = de; inicio <= ate; inicio = somarMeses(inicio, max)) {
    const fim = somarMeses(inicio, max - 1);
    blocos.push({ de: inicio, ate: fim < ate ? fim : ate });
  }
  return blocos;
}

export function nomeMes(competencia: string): string {
  const [a, m] = competencia.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
}

/** Campo <input type="month"> ("2026-12") → competência "2026-12-01". Inválido → null. */
export function mesDeCampo(valor: string | null | undefined): string | null {
  const m = (valor ?? "").match(/^(\d{4})-(0[1-9]|1[0-2])$/);
  return m ? `${m[1]}-${m[2]}-01` : null;
}

/** Campo de data "2026-12-15" → "2026-12-01"; null se a data não for válida (ex.: 31/02). */
export function mesDeData(valor: string | null | undefined): string | null {
  const m = (valor ?? "").match(/^(\d{4})-(0[1-9]|1[0-2])-(\d{2})$/);
  if (!m) return null;
  const dia = Number(m[3]);
  const ultimo = new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).getUTCDate();
  return dia >= 1 && dia <= ultimo ? `${m[1]}-${m[2]}-01` : null;
}

/** "2026-12-15" → "2026-12-01" (competência padrão de uma data). */
export function mesDaData(data: string): string {
  return `${data.slice(0, 7)}-01`;
}

/** Data sugerida ao pagar/receber no mês: hoje, se hoje é desse mês; senão, o vencimento. */
export function dataSugerida(competencia: string, vencimento: string, hoje: string): string {
  return hoje.slice(0, 7) === competencia.slice(0, 7) ? hoje : vencimento;
}

/** "2026-12-01" → "2026-12" (formato da URL) */
export function mesParam(competencia: string): string {
  return competencia.slice(0, 7);
}
