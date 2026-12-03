/**
 * RF26 · Histórico de alterações: transforma cada linha do audit_log (antes/depois em JSON) numa frase legível.
 * Esconde o que o sistema faz sozinho (fatura criada pela compra) e alterações sem campo visível.
 */
import { ROTULO_HISTORICO_DIVIDA, ROTULO_LANCAMENTO, ROTULO_NATUREZA_RECEITA, TIPOS_CONTA, TIPOS_CREDOR } from "@/lib/cadastros";
import type { TipoLancamento } from "@/lib/dados";
import { brl, dataBR, FUSO, nomeMes, num } from "@/lib/format";

type Linha = Record<string, unknown>;

export type RegistroAuditoria = {
  id: number;
  tabela: string;
  registro_id: string | null;
  acao: "INSERT" | "UPDATE" | "DELETE";
  usuario_id: string | null;
  em: string;
  antes: Linha | null;
  depois: Linha | null;
};

/** Nomes por id, para trocar ids por nomes. Quem não está aqui foi excluído. */
export type NomesHistorico = {
  pessoas: Map<string, string>;
  contas: Map<string, string>;
  categorias: Map<string, string>;
  cartoes: Map<string, string>;
  dividas: Map<string, string>;
  metas: Map<string, string>;
};

export type ItemHistorico = {
  id: number;
  em: string;
  usuarioId: string | null;
  quem: string;
  /** "cancelou o lançamento "Mercado"" */
  frase: string;
  /** "valor: R$ 100,00 → R$ 120,00" (alteração) ou "valor: R$ 100,00" (inclusão/exclusão) */
  detalhes: string[];
};

/** Filtro "tipo de cadastro" da tela: cada opção cobre uma ou mais tabelas. */
export const TIPOS_HISTORICO = [
  { valor: "lancamentos", rotulo: "Lançamentos", tabelas: ["lancamentos"] },
  { valor: "compras", rotulo: "Compras no cartão", tabelas: ["compras_cartao"] },
  { valor: "faturas", rotulo: "Faturas", tabelas: ["faturas"] },
  { valor: "recorrencias", rotulo: "Contas a pagar e a receber", tabelas: ["recorrencias"] },
  { valor: "previstos", rotulo: "Caixinhas", tabelas: ["previstos"] },
  { valor: "orcamento", rotulo: "Planejamento", tabelas: ["orcamento_itens"] },
  { valor: "dividas", rotulo: "Dívidas", tabelas: ["dividas", "movimentos_divida"] },
  { valor: "metas", rotulo: "Metas", tabelas: ["metas"] },
  { valor: "contas", rotulo: "Contas", tabelas: ["contas"] },
  { valor: "cartoes", rotulo: "Cartões", tabelas: ["cartoes"] },
  { valor: "categorias", rotulo: "Categorias", tabelas: ["categorias"] },
  { valor: "membros", rotulo: "Membros", tabelas: ["membros"] },
] as const;

/** Campos mostrados, com o nome amigável. Os demais (ids internos, datas de criação) ficam de fora. */
const CAMPOS: Record<string, string> = {
  descricao: "descrição", nome: "nome", credor: "credor",
  valor: "valor", valor_total: "valor total", valor_previsto: "valor", valor_planejado: "planejado",
  valor_informado: "valor do banco", valor_original: "valor original", valor_alvo: "valor alvo",
  parcela_combinada: "parcela combinada", saldo_inicial: "saldo inicial", limite: "limite",
  data: "data", data_compra: "data da compra", data_saldo_inicial: "data do saldo inicial", data_inicio: "início",
  data_alvo: "data alvo", concluida_em: "concluída em",
  competencia: "mês", primeira_competencia: "fatura da 1ª parcela", inicio_mes: "a partir de", fim_mes: "até",
  status: "situação", tipo: "tipo", natureza: "tipo", natureza_receita: "tipo de renda", forma: "forma de pagamento",
  alvo: "item", tipo_credor: "tipo de credor", papel: "papel",
  conta_origem_id: "saiu de", conta_destino_id: "entrou em", conta_id: "conta", conta_pagamento_id: "conta de pagamento",
  categoria_id: "categoria", pai_id: "categoria principal", cartao_id: "cartão", divida_id: "dívida", meta_id: "meta",
  titular_id: "titular", responsavel_id: "responsável", membro_id: "pessoa",
  num_parcelas: "parcelas", parcelas_pagas_antes: "parcelas já pagas", dia_fechamento: "dia de fechamento",
  dia_vencimento: "dia de vencimento", taxa_juros_mensal: "juros ao mês", prioridade: "prioridade",
  instituicao: "instituição", observacao: "observação", cor: "cor", essencial: "essencial",
  ativa: "ativa", ativo: "ativo", reserva_emergencia: "reserva de emergência",
};

/** Na inclusão e na exclusão, só o essencial (na alteração, tudo o que mudou). */
const RESUMO = [
  "tipo", "valor", "valor_total", "valor_previsto", "valor_planejado", "valor_informado", "valor_original", "valor_alvo",
  "saldo_inicial", "limite", "num_parcelas", "data", "data_compra", "competencia", "inicio_mes",
  "categoria_id", "conta_origem_id", "conta_destino_id", "conta_id", "cartao_id", "responsavel_id", "papel",
];

/** Campos que já viram o nome do registro na frase: não se repetem no resumo. */
const NO_NOME: Record<string, string[]> = {
  previstos: ["categoria_id"],
  orcamento_itens: ["categoria_id", "divida_id", "meta_id", "membro_id", "competencia"],
  faturas: ["cartao_id", "competencia"],
  movimentos_divida: ["divida_id"],
};

const MOEDA = new Set(["valor", "valor_total", "valor_previsto", "valor_planejado", "valor_informado", "valor_original",
  "valor_alvo", "parcela_combinada", "saldo_inicial", "limite"]);
const MES = new Set(["competencia", "primeira_competencia", "inicio_mes", "fim_mes"]);
const DATA = new Set(["data", "data_compra", "data_saldo_inicial", "data_inicio", "data_alvo", "concluida_em"]);
const ID: Record<string, keyof NomesHistorico> = {
  conta_origem_id: "contas", conta_destino_id: "contas", conta_id: "contas", conta_pagamento_id: "contas",
  categoria_id: "categorias", pai_id: "categorias", cartao_id: "cartoes", divida_id: "dividas", meta_id: "metas",
  titular_id: "pessoas", responsavel_id: "pessoas", membro_id: "pessoas",
};

const ROTULO_ENUM: Record<string, Record<string, string>> = {
  status: { efetivado: "ativo", cancelado: "cancelado", previsto: "previsto" },
  natureza: { fixa: "fixa", variavel: "variável", avulsa: "avulsa" },
  natureza_receita: Object.fromEntries(Object.entries(ROTULO_NATUREZA_RECEITA).map(([k, v]) => [k, v.toLowerCase()])),
  forma: { conta: "conta", cartao: "cartão" },
  alvo: { categoria: "categoria", divida: "dívida", meta: "meta", livre: "dinheiro livre" },
  papel: { admin: "admin", membro: "membro" },
  tipo_credor: Object.fromEntries(TIPOS_CREDOR.map((t) => [t.valor, t.rotulo])),
};

/** O "tipo" muda de sentido conforme a tabela. */
function rotuloTipo(tabela: string, v: string): string {
  if (tabela === "lancamentos") return ROTULO_LANCAMENTO[v as TipoLancamento] ?? v;
  if (tabela === "contas") return TIPOS_CONTA.find((t) => t.valor === v)?.rotulo ?? v;
  if (tabela === "movimentos_divida") return ROTULO_HISTORICO_DIVIDA[v as keyof typeof ROTULO_HISTORICO_DIVIDA] ?? v;
  return v === "receita" ? "Receita" : v === "despesa" ? "Despesa" : v; // igual aos lançamentos
}

/** Valor de um campo, pronto para ler. */
export function formatarCampo(tabela: string, campo: string, v: unknown, nomes: NomesHistorico): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (MOEDA.has(campo)) return brl(num(v as number | string));
  if (campo === "taxa_juros_mensal") return `${String(v).replace(".", ",")}%`;
  const s = String(v);
  if (MES.has(campo)) return nomeMes(s);
  if (DATA.has(campo)) return dataBR(s);
  if (ID[campo]) return nomes[ID[campo]].get(s) ?? "(excluído)";
  if (campo === "tipo") return rotuloTipo(tabela, s);
  return ROTULO_ENUM[campo]?.[s] ?? s;
}

/** "o lançamento", "a conta fixa"… (o artigo concorda com o nome) */
function oQue(tabela: string, l: Linha): string {
  switch (tabela) {
    case "lancamentos": return "o lançamento";
    case "contas": return "a conta";
    case "cartoes": return "o cartão";
    case "categorias": return "a categoria";
    case "recorrencias": return `${l.tipo === "receita" ? "a renda" : "a conta"} ${l.natureza === "variavel" ? "variável" : l.natureza === "avulsa" ? "avulsa" : "fixa"}`;
    case "faturas": return "a fatura";
    case "compras_cartao": return "a compra";
    case "dividas": return "a dívida";
    case "movimentos_divida": return "o ajuste da dívida";
    case "metas": return "a meta";
    case "orcamento_itens": return "o planejamento de";
    case "membros": return "o membro";
    case "previstos": return "a caixinha de";
    default: return "o registro";
  }
}

/** Como o registro é chamado na frase (entre aspas). */
function nomeDoRegistro(tabela: string, l: Linha, nomes: NomesHistorico): string {
  const id = (campo: string) => formatarCampo(tabela, campo, l[campo], nomes);
  switch (tabela) {
    case "faturas": return `${id("cartao_id")} · ${id("competencia")}`;
    case "movimentos_divida": return id("divida_id");
    case "membros": return nomes.pessoas.get(String(l.usuario_id)) ?? "(excluído)";
    case "previstos": return id("categoria_id");
    case "orcamento_itens": {
      const alvo = l.alvo === "divida" ? id("divida_id") : l.alvo === "meta" ? id("meta_id")
        : l.alvo === "livre" ? `dinheiro livre de ${id("membro_id")}` : id("categoria_id");
      return `${alvo} · ${id("competencia")}`;
    }
    case "dividas": return String(l.credor ?? "—");
    default: return String(l.descricao ?? l.nome ?? "—");
  }
}

function igual(a: unknown, b: unknown): boolean {
  if (typeof a === "number" || typeof b === "number") return num(a as number) === num(b as number);
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Uma linha do audit_log → item da tela. null = não mostrar (automático ou sem mudança visível). */
export function descreverRegistro(r: RegistroAuditoria, nomes: NomesHistorico): ItemHistorico | null {
  if (r.tabela === "faturas" && r.acao === "INSERT") return null; // a fatura nasce sozinha com a 1ª compra do mês
  const linha = r.depois ?? r.antes;
  if (!linha) return null;

  let verbo = r.acao === "INSERT" ? (r.tabela === "lancamentos" ? "registrou" : "criou") : r.acao === "DELETE" ? "excluiu" : "alterou";
  let detalhes: string[];

  if (r.acao === "UPDATE") {
    const antes = r.antes ?? {};
    const depois = r.depois ?? {};
    let campos = Object.keys(CAMPOS).filter((c) => (c in antes || c in depois) && !igual(antes[c], depois[c]));
    if (r.tabela === "lancamentos" && campos.includes("status")) {
      if (depois.status === "cancelado") verbo = "cancelou";
      else if (antes.status === "cancelado") verbo = "reativou";
      campos = campos.filter((c) => c !== "status");
    }
    if (campos.length === 0 && verbo === "alterou") return null;
    detalhes = campos.map((c) =>
      `${CAMPOS[c]}: ${formatarCampo(r.tabela, c, antes[c], nomes)} → ${formatarCampo(r.tabela, c, depois[c], nomes)}`);
  } else {
    const noNome = NO_NOME[r.tabela] ?? [];
    detalhes = RESUMO.filter((c) => !noNome.includes(c) && linha[c] !== null && linha[c] !== undefined && linha[c] !== "")
      .map((c) => `${CAMPOS[c]}: ${formatarCampo(r.tabela, c, linha[c], nomes)}`);
  }

  const quem = r.usuario_id ? nomes.pessoas.get(r.usuario_id) ?? "Ex-membro" : "Sistema";
  return {
    id: r.id,
    em: r.em,
    usuarioId: r.usuario_id,
    quem,
    frase: `${verbo} ${oQue(r.tabela, linha)} “${nomeDoRegistro(r.tabela, linha, nomes)}”`,
    detalhes,
  };
}

const quandoFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: FUSO, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});

/** "2026-12-02T17:32:00Z" → "02/12, 14:32" (horário de São Paulo) */
export function quando(em: string): string {
  return quandoFmt.format(new Date(em));
}

/** Início e fim (exclusivo) de um mês no horário de São Paulo, para filtrar o audit_log por "em". */
export function intervaloDoMes(competencia: string, proxima: string): { de: string; ate: string } {
  // O Brasil não tem horário de verão desde 2019: São Paulo é sempre UTC−3
  return { de: `${competencia}T00:00:00-03:00`, ate: `${proxima}T00:00:00-03:00` };
}
