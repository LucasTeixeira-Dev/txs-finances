/** Rótulos dos cadastros, usados tanto nas páginas (servidor) quanto nos formulários (cliente). */

import type { TipoConta } from "@/lib/dados";

export const TIPOS_CONTA: { valor: TipoConta; rotulo: string }[] = [
  { valor: "corrente", rotulo: "Conta corrente" },
  { valor: "poupanca", rotulo: "Poupança" },
  { valor: "carteira", rotulo: "Carteira (dinheiro)" },
  { valor: "investimento", rotulo: "Investimento" },
  { valor: "livre", rotulo: "Livre (pessoal, com titular)" },
];

export const DIAS_DO_MES = Array.from({ length: 31 }, (_, i) => i + 1);
