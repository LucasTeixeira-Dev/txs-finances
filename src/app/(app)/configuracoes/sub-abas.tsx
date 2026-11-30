"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const SUB_ABAS = [
  { href: "/configuracoes", rotulo: "Membros" },
  { href: "/configuracoes/contas", rotulo: "Contas" },
  { href: "/configuracoes/cartoes", rotulo: "Cartões" },
  { href: "/configuracoes/categorias", rotulo: "Categorias" },
] as const;

export function SubAbas() {
  const caminho = usePathname();
  return (
    <nav aria-label="Seções de configurações" className="flex gap-1 overflow-x-auto border-b border-zinc-200 dark:border-zinc-800">
      {SUB_ABAS.map((aba) => {
        const ativa = caminho === aba.href;
        return (
          <Link
            key={aba.href}
            href={aba.href}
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
