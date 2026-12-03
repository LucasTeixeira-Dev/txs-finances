/**
 * RF05 · Primeiros passos: os 8 passos do cadastro inicial, na ordem. A carteira (casa) já existe quando o
 * assistente abre. Cada passo conta como feito quando há pelo menos um cadastro dele, e pode ser pulado.
 */

/** Quantos cadastros a carteira tem de cada tipo (contados no banco). */
export type Contagens = {
  membros: number;
  contas: number;
  cartoes: number;
  categorias: number;
  contasFixas: number;
  entradas: number;
  dividas: number;
  metas: number;
};

export type ChavePasso = keyof Contagens;

export const PASSOS: { chave: ChavePasso; titulo: string; rotulo: string; href: string; minimo: number }[] = [
  { chave: "membros", titulo: "A outra pessoa", rotulo: "Adicionar a outra pessoa", href: "/configuracoes", minimo: 2 },
  { chave: "contas", titulo: "Contas bancárias", rotulo: "Contas bancárias com saldo inicial", href: "/configuracoes/contas", minimo: 1 },
  { chave: "cartoes", titulo: "Cartões", rotulo: "Cartões", href: "/configuracoes/cartoes", minimo: 1 },
  { chave: "categorias", titulo: "Categorias", rotulo: "Categorias", href: "/configuracoes/categorias", minimo: 1 },
  { chave: "entradas", titulo: "Contas a receber", rotulo: "Contas a receber (salários…)", href: "/contas", minimo: 1 },
  { chave: "contasFixas", titulo: "Contas a pagar", rotulo: "Contas a pagar (aluguel, luz…)", href: "/contas/pagar", minimo: 1 },
  { chave: "dividas", titulo: "Dívidas", rotulo: "Dívidas (se houver)", href: "/dividas", minimo: 1 },
  { chave: "metas", titulo: "Metas", rotulo: "Metas e reserva de emergência", href: "/metas", minimo: 1 },
];

export function passoFeito(chave: ChavePasso, contagens: Contagens): boolean {
  const passo = PASSOS.find((p) => p.chave === chave);
  return passo ? contagens[chave] >= passo.minimo : false;
}

/** Quantos passos estão feitos e qual o primeiro pendente (1 a 8; null quando todos estão feitos). */
export function progresso(contagens: Contagens): { feitos: number; total: number; proximo: number | null } {
  const feitos = PASSOS.map((p) => passoFeito(p.chave, contagens));
  const pendente = feitos.indexOf(false);
  return { feitos: feitos.filter(Boolean).length, total: PASSOS.length, proximo: pendente === -1 ? null : pendente + 1 };
}

/** ?passo=N → número válido (1 a 8). Inválido ou ausente → o primeiro pendente, ou 1. */
export function passoDe(param: string | string[] | undefined, contagens: Contagens): number {
  const n = Number(Array.isArray(param) ? param[0] : param);
  if (Number.isInteger(n) && n >= 1 && n <= PASSOS.length) return n;
  return progresso(contagens).proximo ?? 1;
}
