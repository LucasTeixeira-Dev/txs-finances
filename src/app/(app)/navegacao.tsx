"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { ABAS, comMes } from "./menu";
import { useMesEscolhido } from "./mes-escolhido";

/** Menu principal. Os links levam o mês escolhido (?mes) quando a tela de destino mostra um mês. */
export function Navegacao() {
  return (
    <Suspense fallback={<Abas mes={null} />}>
      <AbasComMes />
    </Suspense>
  );
}

function AbasComMes() {
  return <Abas mes={useMesEscolhido()} />;
}

function Abas({ mes }: { mes: string | null }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Abas" className="sem-barra flex gap-1 overflow-x-auto md:flex-col">
      {ABAS.map((aba) => {
        const ativa = [aba.href, ...(aba.tambem ?? [])].some((h) => caminho === h || caminho.startsWith(`${h}/`));
        return (
          <Link
            key={aba.href}
            href={comMes(aba.href, mes)}
            aria-current={ativa ? "page" : undefined}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
              ativa
                ? "bg-emerald-700 font-medium text-white"
                : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            }`}
          >
            {aba.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
