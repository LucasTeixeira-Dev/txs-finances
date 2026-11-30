import Link from "next/link";
import { mesParam, nomeMes, somarMeses } from "@/lib/format";

/** ◀ Dez 2026 ▶ — navega entre meses pela URL (?mes=AAAA-MM). */
export function SeletorMes({ caminho, competencia }: { caminho: string; competencia: string }) {
  const anterior = somarMeses(competencia, -1);
  const proximo = somarMeses(competencia, 1);
  const estilo =
    "inline-flex size-9 items-center justify-center rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800";
  return (
    <div className="flex items-center gap-2">
      <Link href={`${caminho}?mes=${mesParam(anterior)}`} className={estilo} aria-label={`Mês anterior: ${nomeMes(anterior)}`}>◀</Link>
      <span className="min-w-24 text-center font-semibold tabular-nums">{nomeMes(competencia)}</span>
      <Link href={`${caminho}?mes=${mesParam(proximo)}`} className={estilo} aria-label={`Próximo mês: ${nomeMes(proximo)}`}>▶</Link>
    </div>
  );
}
