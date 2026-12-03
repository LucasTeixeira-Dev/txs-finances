"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Bloco da conta (perfil, carteira, ajuda, sair).
 * No computador fica sempre aberto no rodapé do menu; no celular vira só o avatar no topo
 * e abre como uma janelinha ao tocar (economiza o espaço que o bloco ocupava acima da página).
 */
export function MenuConta({ botao, children }: { botao: ReactNode; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const caminho = usePathname();
  const [caminhoAnterior, setCaminhoAnterior] = useState(caminho);
  const raiz = useRef<HTMLDivElement>(null);

  // Fecha ao trocar de página
  if (caminhoAnterior !== caminho) {
    setCaminhoAnterior(caminho);
    setAberto(false);
  }

  // Fecha com Esc ou tocando fora
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAberto(false);
    };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", fora);
      document.removeEventListener("keydown", esc);
    };
  }, [aberto]);

  return (
    <div ref={raiz} className="absolute right-3 top-3 md:static md:mt-4 md:border-t md:border-zinc-200 md:px-3 md:pt-4 md:dark:border-zinc-800">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        aria-controls="menu-conta"
        aria-label="Perfil, carteira, ajuda e sair"
        className="rounded-full focus-visible:outline-2 focus-visible:outline-emerald-700 md:hidden"
      >
        {botao}
      </button>
      <div
        id="menu-conta"
        className={`${aberto ? "flex" : "hidden"} absolute right-0 top-11 z-20 w-64 flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3 text-xs text-zinc-600 shadow-lg dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 md:static md:flex md:w-auto md:rounded-none md:border-0 md:bg-transparent md:p-0 md:shadow-none md:dark:bg-transparent`}
      >
        {children}
      </div>
    </div>
  );
}
