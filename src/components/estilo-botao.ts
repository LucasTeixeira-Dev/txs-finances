/**
 * Visual único dos botões: o <button> (Botao), o <summary> que abre um painel (Expansivel) e os botões
 * que abrem janelas têm a mesma altura, o mesmo espaçamento e a mesma fonte, lado a lado ou não.
 */
const base = "inline-flex h-10 items-center justify-center gap-1 rounded-lg px-4 text-sm font-medium transition-colors";

export const ESTILO_BOTAO = {
  primario: `${base} bg-emerald-700 text-white hover:bg-emerald-800 disabled:bg-emerald-700/50`,
  secundario: `${base} border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800`,
} as const;
