/** Rótulos dos cadastros, usados tanto nas páginas (servidor) quanto nos formulários (cliente). */

import type { Categoria, Conta, Membro, TipoConta, TipoLancamento } from "@/lib/dados";

export const TIPOS_CONTA: { valor: TipoConta; rotulo: string }[] = [
  { valor: "corrente", rotulo: "Conta corrente" },
  { valor: "poupanca", rotulo: "Poupança" },
  { valor: "carteira", rotulo: "Carteira (dinheiro)" },
  { valor: "investimento", rotulo: "Investimento" },
  { valor: "livre", rotulo: "Livre (pessoal, com titular)" },
];

export const DIAS_DO_MES = Array.from({ length: 31 }, (_, i) => i + 1);

export const ROTULO_LANCAMENTO: Record<TipoLancamento, string> = {
  receita: "Receita",
  despesa: "Despesa",
  transferencia: "Transferência",
  pagamento_fatura: "Pagamento de fatura",
  pagamento_divida: "Pagamento de dívida",
  aporte_meta: "Aporte em meta",
  resgate_meta: "Resgate de meta",
};

export const ROTULO_NATUREZA_RECEITA = { fixa: "Fixa", variavel: "Variável", avulsa: "Avulsa" } as const;

/** Tipos de conta a pagar/receber, com a explicação curta usada no cadastro e nas listas. */
export const TIPOS_RECORRENCIA = [
  { valor: "fixa", rotulo: "Fixa", grupo: "Fixas", explica: "se repete todo mês com o mesmo valor" },
  { valor: "variavel", rotulo: "Variável", grupo: "Variáveis", explica: "se repete todo mês, mas o valor muda" },
  { valor: "avulsa", rotulo: "Avulsa", grupo: "Avulsas", explica: "acontece uma vez só" },
] as const;

export const ROTULO_SITUACAO = {
  paga: "Paga", recebida: "Recebida", pendente: "Pendente", atrasada: "Atrasada", nao_cobrada: "Não cobrada este mês",
} as const;

export type Opcao = { valor: string; rotulo: string };

/** Categorias ativas de um tipo, com subcategoria como "Principal › Sub", em ordem alfabética. */
export function opcoesCategoria(categorias: Categoria[], tipo: "receita" | "despesa", incluirId?: string | null): Opcao[] {
  const nome = new Map(categorias.map((c) => [c.id, c.nome]));
  return categorias
    .filter((c) => c.tipo === tipo && (c.ativa || c.id === incluirId))
    .map((c) => ({ valor: c.id, rotulo: (c.pai_id ? `${nome.get(c.pai_id)} › ${c.nome}` : c.nome) + (c.ativa ? "" : " (inativa)") }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
}

/** Contas ativas do pote (sem as livres), mais a livre se pedido. */
export function opcoesConta(contas: Conta[], { comLivre = false, incluirId }: { comLivre?: boolean; incluirId?: string | null } = {}): Opcao[] {
  return contas
    .filter((c) => (c.ativa && (comLivre || c.tipo !== "livre")) || c.id === incluirId)
    .map((c) => ({ valor: c.id, rotulo: c.rotulo + (c.tipo === "livre" ? " (livre)" : "") + (c.ativa ? "" : " (inativa)") }));
}

export type GrupoTitular<T> = { chave: string; titulo: string; cor: string | null; itens: T[] };

/**
 * Contas ou cartões separados por titular: quem está usando primeiro, depois os outros membros
 * na ordem da carteira e, por último, os sem titular. Grupo vazio não aparece.
 */
export function agruparPorTitular<T extends { titular_id: string | null }>(
  itens: T[], membros: Pick<Membro, "usuario_id" | "nome" | "cor">[], usuarioId: string,
): GrupoTitular<T>[] {
  const ordem = [...membros].sort((a, b) => Number(b.usuario_id === usuarioId) - Number(a.usuario_id === usuarioId));
  const grupos: GrupoTitular<T>[] = ordem.map((m) => ({
    chave: m.usuario_id,
    titulo: m.usuario_id === usuarioId ? `${m.nome} (você)` : m.nome,
    cor: m.cor,
    itens: itens.filter((i) => i.titular_id === m.usuario_id),
  }));
  // o titular é sempre membro (FK); quem não casar com nenhum grupo fica no último, para nunca sumir da lista
  const membrosIds = new Set(membros.map((m) => m.usuario_id));
  grupos.push({
    chave: "sem-titular", titulo: "Da carteira (sem titular)", cor: null,
    itens: itens.filter((i) => i.titular_id === null || !membrosIds.has(i.titular_id)),
  });
  return grupos.filter((g) => g.itens.length > 0);
}

/** C07 · situação da fatura */
export const ROTULO_FATURA = {
  sem_valor: "Sem valor",
  paga: "Paga",
  aberta: "Aberta",
  vencida: "Vencida",
  parcial: "Paga em parte",
  fechada: "Fechada",
} as const;

/** C16 · situação de uma linha do orçamento */
export const ROTULO_ORCAMENTO = {
  pendente: "Pendente",
  estourado: "Estourado",
  no_limite: "No limite",
  atencao: "Atenção",
  ok: "Ok",
  sem_planejamento: "Sem planejamento",
  vazio: "—",
  atingido: "Atingido",
} as const;

export const TIPOS_CREDOR = [
  { valor: "pessoa", rotulo: "Pessoa" },
  { valor: "banco", rotulo: "Banco" },
  { valor: "governo", rotulo: "Governo (impostos)" },
  { valor: "empresa", rotulo: "Empresa / loja" },
  { valor: "outro", rotulo: "Outro" },
] as const;

export const ROTULO_HISTORICO_DIVIDA = {
  juros: "Juros",
  acrescimo: "Acréscimo",
  desconto: "Desconto",
  pagamento_anterior: "Pago antes da plataforma",
  pagamento: "Pagamento",
} as const;
