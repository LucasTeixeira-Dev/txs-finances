"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { comMes } from "@/app/(app)/menu";
import { useMesEscolhido } from "@/app/(app)/mes-escolhido";

type Aba = { href: string; rotulo: string };

/**
 * Sub-abas de uma seção (ex.: Configurações, Contas do mês). A ativa é a do caminho exato.
 * Como no menu, o mês escolhido vai junto quando a sub-aba mostra um mês.
 */
export function SubAbas({ abas, rotulo }: { abas: readonly Aba[]; rotulo: string }) {
  return (
    <Suspense fallback={<Lista abas={abas} rotulo={rotulo} mes={null} />}>
      <ListaComMes abas={abas} rotulo={rotulo} />
    </Suspense>
  );
}

function ListaComMes({ abas, rotulo }: { abas: readonly Aba[]; rotulo: string }) {
  return <Lista abas={abas} rotulo={rotulo} mes={useMesEscolhido()} />;
}

function Lista({ abas, rotulo, mes }: { abas: readonly Aba[]; rotulo: string; mes: string | null }) {
  const caminho = usePathname();
  return (
    <nav aria-label={rotulo} className="sem-barra flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
      {abas.map((aba) => {
        const ativa = caminho === aba.href;
        return (
          <Link
            key={aba.href}
            href={comMes(aba.href, mes)}
            aria-current={ativa ? "page" : undefined}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors ${
              ativa
                ? "border-emerald-700 font-medium text-emerald-800 dark:text-emerald-400"
                : "border-transparent text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            {aba.rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
