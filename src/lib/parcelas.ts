import { somarMeses } from "@/lib/format";

/** Dia `dia` no mês de `competencia` ("AAAA-MM-01"), limitado ao último dia do mês (31 em fevereiro → 28/29). */
function diaNoMes(competencia: string, dia: number): number {
  const [a, m] = competencia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return Math.min(dia, ultimo);
}

/**
 * C02 · Em qual fatura (mês de vencimento) cai a 1ª parcela. Mesmo cálculo do banco (fn_competencia_compra):
 * compra no dia do fechamento ou depois → fecha no mês seguinte; vencimento antes/no dia do fechamento → vence no mês seguinte.
 */
export function primeiraFatura(dataCompra: string, fechamento: number, vencimento: number): string {
  const mes = `${dataCompra.slice(0, 7)}-01`;
  const dia = Number(dataCompra.slice(8, 10));
  const mesFechamento = dia >= diaNoMes(mes, fechamento) ? somarMeses(mes, 1) : mes;
  return vencimento <= fechamento ? somarMeses(mesFechamento, 1) : mesFechamento;
}

/** Fatura da parcela `numero` (1 = a primeira). */
export function faturaDaParcela(primeira: string, numero: number): string {
  return somarMeses(primeira, numero - 1);
}
