import Link from "next/link";
import { ConfirmarAviso } from "@/components/confirmar";
import { sujeito, type Aviso } from "@/lib/avisos";
import type { Opcao } from "@/lib/cadastros";
import { brl } from "@/lib/format";

/** Cor do aviso: vermelho atrasado, âmbar hoje/amanhã, neutro nos próximos dias. */
function cor(dias: number): string {
  if (dias < 0) return "bg-red-600";
  if (dias <= 1) return "bg-amber-500";
  return "bg-zinc-400";
}

/**
 * "Sua conta Aluguel vence amanhã · R$ 2.000,00", com link para a tela onde se paga.
 * Com `acoes`, contas a pagar e parcelas de dívida ganham [Confirmar pagamento] [Não confirmar].
 */
export function ListaAvisos({ avisos, acoes }: { avisos: Aviso[]; acoes?: { hoje: string; contas: Opcao[] } }) {
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {avisos.map((a) => (
        <li key={`${a.tipo}-${a.id}-${a.vencimento}`}>
          <Link href={a.href} className="flex items-start gap-3 py-2.5 text-sm hover:opacity-80">
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${cor(a.dias)}`} />
            <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <span>
                {sujeito(a.tipo)} <strong>{a.nome}</strong>{" "}
                <span className={a.dias < 0 ? "font-medium text-red-700 dark:text-red-400" : ""}>{a.quando}</span>
              </span>
              {a.valor !== null && (
                <span className="tabular-nums text-zinc-600 dark:text-zinc-400">
                  {brl(a.valor)}{a.estimado && <span className="text-xs"> ({a.estimado})</span>}
                </span>
              )}
            </span>
          </Link>
          {acoes && a.confirmacao && <ConfirmarAviso c={a.confirmacao} dias={a.dias} hoje={acoes.hoje} contas={acoes.contas} />}
        </li>
      ))}
    </ul>
  );
}
