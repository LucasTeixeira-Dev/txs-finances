"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ABAS } from "./menu";

export function Navegacao() {
  const caminho = usePathname();
  return (
    <nav aria-label="Abas" className="sem-barra flex gap-1 overflow-x-auto md:flex-col">
      {ABAS.map((aba) => {
        const ativa = caminho === aba.href || caminho.startsWith(`${aba.href}/`);
        return (
          <Link
            key={aba.href}
            href={aba.href}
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
