import { connection } from "next/server";
import Link from "next/link";
import { getAvisos, getCasa } from "@/lib/dados";
import { hojeISO } from "@/lib/format";

/** Sino do menu com o número de avisos de vencimento (vermelho se algo venceu ou vence hoje). */
export async function SinoAvisos() {
  await connection(); // "hoje" vale na hora da requisição
  const casa = await getCasa();
  const avisos = await getAvisos(casa.id, hojeISO());
  const total = avisos.length;
  const urgente = avisos.some((a) => a.dias <= 0);
  const rotulo = total === 0 ? "Avisos de vencimento: nenhum" : `Avisos de vencimento: ${total}`;

  return (
    <Link href="/avisos" aria-label={rotulo} title={rotulo}
      className="relative inline-flex size-9 items-center justify-center rounded-lg text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
      <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {total > 0 && (
        <span className={`absolute -top-0.5 -right-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold text-white ${urgente ? "bg-red-600" : "bg-emerald-700"}`}>
          {total > 99 ? "99+" : total}
        </span>
      )}
    </Link>
  );
}
