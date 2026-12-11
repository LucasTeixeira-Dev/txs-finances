import "server-only";
import type { ResumoPeriodoLinha } from "@/lib/graficos-dados";
import {
  aplicarAjustes, itensContas, itensDividas, itensFaturas, montarAvisos, DIAS_ANTES, DIAS_ATRASO, type AjusteMes, type Aviso,
} from "@/lib/avisos";
import type { RegistroAuditoria } from "@/lib/historico";
import type { Contagens } from "@/lib/primeiros-passos";
import { cookies } from "next/headers";
import { cache } from "react";
import { redirect } from "next/navigation";
import { COOKIE_CARTEIRA } from "@/lib/carteira";
import { somarMeses } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

/**
 * Camada de acesso a dados (DAL).
 * Toda leitura passa por aqui, sempre com a sessão do usuário: o RLS do banco
 * garante que cada um só enxerga as próprias carteiras (tabela "casas" no banco).
 */

export type Numero = number | string | null;

export type Usuario = { id: string; email: string | null };

export type Membro = {
  casa_id: string;
  usuario_id: string;
  papel: "admin" | "membro";
  cor: string;
  nome: string;
  avatar_path: string | null;
};

export type Casa = { id: string; nome: string; papel: "admin" | "membro"; cor: string };

export type ResumoMes = {
  competencia: string;
  renda_planejada: Numero; consumo_planejado: Numero; dividas_planejadas: Numero;
  metas_planejadas: Numero; livre_planejado: Numero; sobra_planejada: Numero;
  renda: Numero; consumo: Numero; consumo_conta: Numero; consumo_cartao: Numero;
  dividas_pagas: Numero; guardado_metas: Numero; investido: Numero; dinheiro_livre: Numero; sobra: Numero;
  faturas_do_mes: Numero; faturas_pagas: Numero; faturas_falta_pagar: Numero; sobra_caixa: Numero;
  fixas_previstas: Numero; fixas_pendentes: Numero; contas_mensais_pendentes: number;
  contas_mensais_estimado: Numero; entradas_previstas: Numero; entradas_pendentes: Numero;
  renda_fixa: Numero; renda_variavel: Numero; renda_avulsa: Numero; falta_sair_mes: Numero;
};

export type Indicadores = {
  competencia: string; renda: Numero; consumo: Numero; sobra: Numero;
  taxa_poupanca: Numero; taxa_amortizacao: Numero;
  comprometimento_credito: Numero; alerta_credito: boolean | null; comprometimento_fixas: Numero;
  consumo_essencial: Numero; consumo_nao_essencial: Numero; pct_essencial: Numero;
  media_essencial_3m: Numero; reserva_saldo: Numero; reserva_meses: Numero;
  renda_var_pct: Numero; consumo_var_pct: Numero; sobra_var_pct: Numero;
};

export type Posicao = {
  saldo_contas: Numero; saldo_investimentos: Numero; saldo_metas: Numero; faturas_em_aberto: Numero;
  dividas: Numero; patrimonio_liquido: Numero; saldo_liquido: Numero; metas_no_liquido: Numero;
  faturas_vencendo_mes: Numero; fixas_pendentes_mes: Numero; dividas_planejadas_pendentes: Numero;
  metas_planejadas_pendentes: Numero; livre_planejado_pendente: Numero; disponivel_para_gastar: Numero;
};

/** Usuário logado (validado pelo Supabase) ou redireciona para /login. */
export async function getUsuario(): Promise<Usuario> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");
  return { id: claims.sub, email: (claims.email as string | undefined) ?? null };
}

/** Todas as carteiras de que o usuário participa, da mais antiga para a mais nova. */
export async function getCarteiras(): Promise<Casa[]> {
  const usuario = await getUsuario();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("membros")
    .select("papel, cor, casas ( id, nome )")
    .eq("usuario_id", usuario.id)
    .order("criado_em", { ascending: true });
  if (error) throw new Error("Não foi possível carregar as carteiras.");
  return (data ?? []).map((m) => {
    const casa = m.casas as unknown as { id: string; nome: string };
    return { id: casa.id, nome: casa.nome, papel: m.papel, cor: m.cor };
  });
}

/**
 * Carteira ativa: a escolhida no seletor (cookie), se o usuário ainda for membro dela;
 * senão, a mais antiga. Null se ele ainda não participa de nenhuma.
 * O cookie só escolhe entre as carteiras que o RLS já liberou: mexer nele não dá acesso a nada.
 */
export async function getCasaOuNull(): Promise<Casa | null> {
  const [carteiras, jar] = await Promise.all([getCarteiras(), cookies()]);
  const escolhida = jar.get(COOKIE_CARTEIRA)?.value;
  return carteiras.find((c) => c.id === escolhida) ?? carteiras[0] ?? null;
}

/** Carteira ativa ou redireciona para o cadastro inicial. */
export async function getCasa(): Promise<Casa> {
  const casa = await getCasaOuNull();
  if (!casa) redirect("/onboarding");
  return casa;
}

/**
 * Primeiro e último mês com dados na carteira (lançamentos, faturas e orçamento), incluindo o mês atual.
 * Usado no "baixar tudo antes de excluir".
 */
export async function getPeriodoDados(casaId: string, atual: string): Promise<{ de: string; ate: string }> {
  const supabase = await createClient();
  const pontas = await Promise.all((["lancamentos", "faturas", "orcamento_itens"] as const).flatMap((tabela) =>
    [true, false].map((asc) => supabase.from(tabela).select("competencia").eq("casa_id", casaId)
      .order("competencia", { ascending: asc }).limit(1).maybeSingle())));
  if (pontas.some((r) => r.error)) throw new Error("Não foi possível ver o período dos dados.");
  const meses = [atual, ...pontas.map((r) => (r.data as { competencia: string } | null)?.competencia).filter((m): m is string => Boolean(m))].sort();
  return { de: meses[0], ate: meses.at(-1)! };
}

export type Perfil = { id: string; nome: string; email: string | null; avatar_path: string | null };

/** Perfil do usuário logado (nome e e-mail). */
export async function getPerfil(): Promise<Perfil> {
  const usuario = await getUsuario();
  const supabase = await createClient();
  const { data, error } = await supabase.from("perfis").select("nome, avatar_path").eq("id", usuario.id).maybeSingle();
  if (error) throw new Error("Não foi possível carregar o perfil.");
  return {
    id: usuario.id,
    nome: data?.nome ?? usuario.email?.split("@")[0] ?? "Você",
    email: usuario.email,
    avatar_path: data?.avatar_path ?? null,
  };
}

/**
 * Links temporários (1 hora) das fotos de perfil. O bucket é privado: o Storage só assina
 * as fotos que o RLS deixa ver (a própria e a de quem divide carteira). Sem foto → sem link.
 */
export async function getFotos(caminhos: (string | null)[]): Promise<Record<string, string>> {
  const validos = [...new Set(caminhos.filter((c): c is string => Boolean(c)))];
  if (validos.length === 0) return {};
  const supabase = await createClient();
  const { data } = await supabase.storage.from("avatares").createSignedUrls(validos, 60 * 60);
  const fotos: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl && !item.error) fotos[item.path] = item.signedUrl;
  }
  return fotos;
}

export async function getMembros(casaId: string): Promise<Membro[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("membros")
    .select("casa_id, usuario_id, papel, cor, perfis ( nome, avatar_path )")
    .eq("casa_id", casaId)
    .order("criado_em", { ascending: true });
  if (error) throw new Error("Não foi possível carregar os membros.");
  return (data ?? []).map((m) => ({
    casa_id: m.casa_id,
    usuario_id: m.usuario_id,
    papel: m.papel,
    cor: m.cor,
    nome: (m.perfis as unknown as { nome: string } | null)?.nome ?? "—",
    avatar_path: (m.perfis as unknown as { avatar_path: string | null } | null)?.avatar_path ?? null,
  }));
}

// ---------------------------------------------------------------- cadastros (etapa 2)

export type TipoConta = "corrente" | "poupanca" | "carteira" | "investimento" | "livre";

export type Conta = {
  id: string; nome: string; tipo: TipoConta; instituicao: string | null; titular_id: string | null;
  saldo_inicial: Numero; data_saldo_inicial: string; ativa: boolean;
  /** C05 · calculado pela vw_saldo_contas (null em conta livre) */
  saldo: Numero;
  /** nome para exibir: "Nome · Titular" quando o nome se repete na carteira (fn_rotulo_conta) */
  rotulo: string;
};

export type Cartao = {
  id: string; nome: string; instituicao: string | null; titular_id: string | null; limite: Numero;
  dia_fechamento: number; dia_vencimento: number; conta_pagamento_id: string | null; ativo: boolean;
  tem_compras: boolean;
  /** C08 · calculados pela vw_limite_cartoes */
  usado: Numero; disponivel: Numero; pct_usado: Numero;
  /** nome para exibir: "Nome · Titular" quando o nome se repete na carteira (fn_rotulo_cartao) */
  rotulo: string;
};

export type Categoria = {
  id: string; nome: string; tipo: "receita" | "despesa"; essencial: boolean;
  pai_id: string | null; cor: string | null; ativa: boolean;
};

export async function getContas(casaId: string): Promise<Conta[]> {
  const supabase = await createClient();
  const [contas, saldos] = await Promise.all([
    supabase.from("contas")
      .select("id, nome, tipo, instituicao, titular_id, saldo_inicial, data_saldo_inicial, ativa")
      .eq("casa_id", casaId).order("nome"),
    supabase.from("vw_saldo_contas").select("id, saldo, rotulo").eq("casa_id", casaId),
  ]);
  if (contas.error || saldos.error) throw new Error("Não foi possível carregar as contas.");
  const saldoPorId = new Map((saldos.data ?? []).map((s) => [s.id as string, s]));
  return (contas.data ?? []).map((c) => {
    const s = saldoPorId.get(c.id);
    return { ...c, saldo: (s?.saldo as Numero) ?? null, rotulo: (s?.rotulo as string | null) ?? c.nome } as Conta;
  });
}

export async function getCartoes(casaId: string): Promise<Cartao[]> {
  const supabase = await createClient();
  const [cartoes, limites] = await Promise.all([
    supabase.from("cartoes")
      .select("id, nome, instituicao, titular_id, limite, dia_fechamento, dia_vencimento, conta_pagamento_id, ativo, compras_cartao(count)")
      .eq("casa_id", casaId).order("nome"),
    supabase.from("vw_limite_cartoes").select("id, usado, disponivel, pct_usado, rotulo").eq("casa_id", casaId),
  ]);
  if (cartoes.error || limites.error) throw new Error("Não foi possível carregar os cartões.");
  const limitePorId = new Map((limites.data ?? []).map((l) => [l.id as string, l]));
  return (cartoes.data ?? []).map(({ compras_cartao, ...k }) => {
    const l = limitePorId.get(k.id);
    const compras = (compras_cartao as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
    return {
      ...k, tem_compras: compras > 0, usado: l?.usado ?? null, disponivel: l?.disponivel ?? null, pct_usado: l?.pct_usado ?? null,
      rotulo: l?.rotulo ?? k.nome,
    } as Cartao;
  });
}

export async function getCategorias(casaId: string): Promise<Categoria[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("categorias")
    .select("id, nome, tipo, essencial, pai_id, cor, ativa")
    .eq("casa_id", casaId)
    .order("tipo") // ordem do enum: receita, depois despesa
    .order("nome");
  if (error) throw new Error("Não foi possível carregar as categorias.");
  return (data ?? []) as Categoria[];
}

// ---------------------------------------------------------------- lançamentos e recorrências (etapa 3)

export type TipoLancamento =
  | "receita" | "despesa" | "transferencia" | "pagamento_fatura" | "pagamento_divida" | "aporte_meta" | "resgate_meta";

export type Lancamento = {
  id: string; tipo: TipoLancamento; descricao: string; valor: Numero; data: string; competencia: string;
  conta_origem_id: string | null; conta_destino_id: string | null; categoria_id: string | null;
  recorrencia_id: string | null; natureza_receita: "fixa" | "variavel" | "avulsa" | null; observacao: string | null;
  status: "previsto" | "efetivado" | "cancelado";
  /** caminho no bucket privado "comprovantes" (abre por /lancamentos/comprovante/{id}) */
  comprovante_path: string | null;
};

/** Lançamentos de uma competência (mês), mais recentes primeiro. Inclui os cancelados (RF11), que a tela mostra riscados. */
export async function getLancamentos(casaId: string, competencia: string): Promise<Lancamento[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lancamentos")
    .select("id, tipo, descricao, valor, data, competencia, conta_origem_id, conta_destino_id, categoria_id, recorrencia_id, natureza_receita, observacao, status, comprovante_path")
    .eq("casa_id", casaId)
    .eq("competencia", competencia)
    .order("data", { ascending: false })
    .order("criado_em", { ascending: false });
  if (error) throw new Error("Não foi possível carregar os lançamentos.");
  return (data ?? []) as Lancamento[];
}

/** Receitas e despesas efetivadas de um intervalo de meses (só competência, tipo e valor): o gráfico de Lançamentos. */
export async function getReceitasDespesasPeriodo(casaId: string, de: string, ate: string) {
  const supabase = await createClient();
  const linhas: { competencia: string; tipo: TipoLancamento; valor: Numero }[] = [];
  // em páginas de 1000 (o limite de linhas por consulta da API)
  for (let inicio = 0; ; inicio += 1000) {
    const { data, error } = await supabase.from("lancamentos").select("competencia, tipo, valor")
      .eq("casa_id", casaId).eq("status", "efetivado").in("tipo", ["receita", "despesa"])
      .gte("competencia", de).lte("competencia", ate)
      .order("id").range(inicio, inicio + 999);
    if (error) throw new Error("Não foi possível carregar os lançamentos dos últimos meses.");
    linhas.push(...((data ?? []) as typeof linhas));
    if ((data ?? []).length < 1000) return linhas;
  }
}

/** Tipo de uma conta a pagar ou a receber: fixa (mesmo valor), variável (valor muda) ou avulsa (uma vez só). */
export type NaturezaRecorrencia = "fixa" | "variavel" | "avulsa";

/** Cadastro das contas a pagar e a receber (tabela recorrencias). */
export type Recorrencia = {
  id: string; descricao: string; tipo: "receita" | "despesa"; natureza: NaturezaRecorrencia; categoria_id: string;
  valor_previsto: Numero; dia_vencimento: number; forma: "conta" | "cartao"; conta_id: string | null;
  cartao_id: string | null; responsavel_id: string | null; inicio_mes: string; fim_mes: string | null;
};

/** C14 · uma linha por recorrência que aparece no mês, com situação calculada pelo banco. */
export type RecorrenciaMes = {
  recorrencia_id: string; descricao: string; tipo: "receita" | "despesa"; natureza: NaturezaRecorrencia;
  categoria_id: string; forma: "conta" | "cartao"; conta_id: string | null; cartao_id: string | null;
  responsavel_id: string | null; valor_previsto: Numero; ultimo_valor: Numero; ultimo_mes: string | null;
  valor_referencia: Numero; vencimento: string; valor_realizado: Numero; diferenca: Numero;
  /** nao_cobrada: marcada como "Não foi cobrada este mês" (Para confirmar) e sem pagamento */
  situacao: "paga" | "recebida" | "pendente" | "atrasada" | "nao_cobrada";
  /** dados do cadastro (para editar, reajustar e remover) */
  cadastro: Recorrencia;
};

/**
 * Só os valores das contas de vários meses (sem o cadastro), em paralelo: o gráfico de 6 meses de A pagar.
 * Um array por competência, na mesma ordem.
 */
export async function getValoresContasMeses(casaId: string, competencias: string[], tipo: "receita" | "despesa") {
  const supabase = await createClient();
  const meses = await Promise.all(competencias.map((c) =>
    supabase.rpc("fn_recorrencias_mes", { p_casa: casaId, p_mes: c }).select("tipo, situacao, valor_referencia, valor_realizado")));
  if (meses.some((m) => m.error)) throw new Error("Não foi possível carregar as contas dos últimos meses.");
  return meses.map((m) => ((m.data ?? []) as Pick<RecorrenciaMes, "tipo" | "situacao" | "valor_referencia" | "valor_realizado">[])
    .filter((r) => r.tipo === tipo));
}

/** C15 · Contas do mês › A receber. */
export type EntradaMes = {
  natureza: "fixa" | "variavel" | "avulsa"; recorrencia_id: string | null; lancamento_id: string | null;
  descricao: string; categoria_id: string; previsto: Numero; recebido: Numero; data: string; situacao: string;
};

export async function getRecorrenciasMes(casaId: string, competencia: string): Promise<RecorrenciaMes[]> {
  const supabase = await createClient();
  const [mes, cadastro] = await Promise.all([
    supabase.rpc("fn_recorrencias_mes", { p_casa: casaId, p_mes: competencia }),
    supabase.from("recorrencias")
      .select("id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, forma, conta_id, cartao_id, responsavel_id, inicio_mes, fim_mes")
      .eq("casa_id", casaId),
  ]);
  if (mes.error || cadastro.error) throw new Error("Não foi possível carregar as contas do mês.");
  const porId = new Map(((cadastro.data ?? []) as Recorrencia[]).map((r) => [r.id, r]));
  return ((mes.data ?? []) as Omit<RecorrenciaMes, "cadastro">[])
    .filter((r) => porId.has(r.recorrencia_id))
    .map((r) => ({ ...r, cadastro: porId.get(r.recorrencia_id)! }))
    .sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.descricao.localeCompare(b.descricao, "pt-BR"));
}

export async function getEntradasMes(casaId: string, competencia: string): Promise<EntradaMes[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_entradas_mes", { p_casa: casaId, p_mes: competencia });
  if (error) throw new Error("Não foi possível carregar as entradas do mês.");
  return ((data ?? []) as EntradaMes[]).sort((a, b) => a.data.localeCompare(b.data));
}

// ---------------------------------------------------------------- cartões, faturas e gastos (etapa 4)

/** C07 · vw_faturas */
export type Fatura = {
  id: string; cartao_id: string; cartao: string; competencia: string; data_fechamento: string; data_vencimento: string;
  valor_informado: Numero; previsto: Numero; pago: Numero; valor: Numero; diferenca_nao_lancada: Numero;
  falta_pagar: Numero; pago_a_maior: Numero;
  situacao: "sem_valor" | "paga" | "aberta" | "vencida" | "parcial" | "fechada";
};

/** C06 · vw_parcelas (com quem usou e a cor fixa dessa pessoa) */
export type Parcela = {
  id: string; compra_id: string; numero: number; num_parcelas: number; parcela_texto: string; valor: Numero;
  valor_total: Numero; data_compra: string; descricao: string; categoria_id: string; categoria: string;
  cartao_id: string; cartao: string; fatura_id: string; competencia: string; responsavel_id: string;
  responsavel: string; cor_responsavel: string; parcelas_restantes_depois: number;
};

export type Compra = {
  id: string; cartao_id: string; data_compra: string; descricao: string; categoria_id: string; valor_total: Numero;
  num_parcelas: number; primeira_competencia: string; responsavel_id: string; recorrencia_id: string | null;
  /** parcelas pagas antes de cadastrar no app (não são criadas) */
  parcelas_pagas_antes: number;
};

/** C12b · vw_cartao_pessoa */
export type UsoPessoa = {
  cartao_id: string; cartao: string; responsavel_id: string; nome: string; cor: string; valor: Numero; compras: number;
};

export async function getFaturasMes(casaId: string, competencia: string): Promise<Fatura[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vw_faturas")
    .select("id, cartao_id, cartao, competencia, data_fechamento, data_vencimento, valor_informado, previsto, pago, valor, diferenca_nao_lancada, falta_pagar, pago_a_maior, situacao")
    .eq("casa_id", casaId).eq("competencia", competencia).order("cartao");
  if (error) throw new Error("Não foi possível carregar as faturas.");
  return (data ?? []) as Fatura[];
}

export async function getParcelasMes(casaId: string, competencia: string): Promise<Parcela[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vw_parcelas")
    .select("id, compra_id, numero, num_parcelas, parcela_texto, valor, valor_total, data_compra, descricao, categoria_id, categoria, cartao_id, cartao, fatura_id, competencia, responsavel_id, responsavel, cor_responsavel, parcelas_restantes_depois")
    .eq("casa_id", casaId).eq("competencia", competencia)
    .order("data_compra", { ascending: false });
  if (error) throw new Error("Não foi possível carregar as compras do cartão.");
  return (data ?? []) as Parcela[];
}

export async function getCompras(casaId: string, ids: string[]): Promise<Compra[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase.from("compras_cartao")
    .select("id, cartao_id, data_compra, descricao, categoria_id, valor_total, num_parcelas, primeira_competencia, responsavel_id, recorrencia_id, parcelas_pagas_antes")
    .eq("casa_id", casaId).in("id", ids);
  if (error) throw new Error("Não foi possível carregar as compras.");
  return (data ?? []) as Compra[];
}

export async function getUsoPorPessoa(casaId: string, competencia: string): Promise<UsoPessoa[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vw_cartao_pessoa")
    .select("cartao_id, cartao, responsavel_id, nome, cor, valor, compras")
    .eq("casa_id", casaId).eq("competencia", competencia).order("cartao").order("nome");
  if (error) throw new Error("Não foi possível carregar o uso dos cartões.");
  return (data ?? []) as UsoPessoa[];
}

/** C22 · fn_gastos_mes */
export type GastoCategoria = {
  categoria_id: string; categoria: string; essencial: boolean; planejado: Numero; pago_conta: Numero;
  cartao: Numero; total: Numero; diferenca: Numero; pct: Numero; situacao: SituacaoOrcamento;
};

/** C22 · fn_gastos_itens (o detalhe de cada categoria) */
export type GastoItem = {
  categoria_id: string; origem: "conta" | "cartao"; data: string; descricao: string; cartao: string | null;
  parcela: string | null; quem_usou: string | null; cor: string | null; valor: Numero;
};

export type SituacaoOrcamento =
  | "pendente" | "estourado" | "no_limite" | "atencao" | "ok" | "sem_planejamento" | "vazio" | "atingido";

/** C16 · fn_orcamento_mes */
export type LinhaOrcamento = {
  bloco: "receitas" | "consumo" | "dividas" | "metas" | "livre"; ref_id: string; nome: string; essencial: boolean | null;
  planejado_informado: Numero; planejado_padrao: Numero; planejado: Numero; realizado: Numero;
  diferenca: Numero; pct: Numero; situacao: SituacaoOrcamento;
};

export async function getGastosMes(casaId: string, competencia: string): Promise<GastoCategoria[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_gastos_mes", { p_casa: casaId, p_mes: competencia });
  if (error) throw new Error("Não foi possível carregar os gastos do mês.");
  return (data ?? []) as GastoCategoria[];
}

export async function getGastosItens(casaId: string, competencia: string): Promise<GastoItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_gastos_itens", { p_casa: casaId, p_mes: competencia });
  if (error) throw new Error("Não foi possível carregar o detalhe dos gastos.");
  return ((data ?? []) as GastoItem[]).sort((a, b) => a.data.localeCompare(b.data));
}

export async function getOrcamentoMes(casaId: string, competencia: string): Promise<LinhaOrcamento[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_orcamento_mes", { p_casa: casaId, p_mes: competencia });
  if (error) throw new Error("Não foi possível carregar o orçamento.");
  return (data ?? []) as LinhaOrcamento[];
}

/** C20 · fn_resumo_periodo (um mês por linha + a linha de total com competencia null) */
export async function getResumoPeriodo(casaId: string, de: string, ate: string): Promise<ResumoPeriodoLinha[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_resumo_periodo", { p_casa: casaId, p_de: de, p_ate: ate });
  if (error) throw new Error("Não foi possível carregar os últimos meses.");
  return (data ?? []) as ResumoPeriodoLinha[];
}

// ---------------------------------------------------------------- dívidas e metas (etapa 5)

/** C09 · vw_saldo_dividas (valor_devido = acordo ou, sem acordo, original; sem parcelas: num_parcelas e parcela nulos) */
export type SaldoDivida = {
  id: string; credor: string; tipo_credor: "pessoa" | "governo" | "banco" | "empresa" | "outro"; descricao: string | null;
  valor_original: Numero; valor_acordo: Numero; valor_devido: Numero; num_parcelas: number | null; parcela_combinada: Numero;
  parcelas_pagas_antes: number; dia_vencimento: number | null; prioridade: number | null;
  acrescimos: Numero; total_pago: Numero; saldo: Numero; quitada: boolean; pct_quitado: Numero;
  parcelas_pagas: number | null; parcelas_faltam: number | null; proxima_parcela: Numero; economia: Numero;
};

/** C10 · vw_saldo_metas */
export type SaldoMeta = {
  id: string; nome: string; reserva_emergencia: boolean; valor_alvo: Numero; data_alvo: string | null; saldo: Numero;
  falta: Numero; pct: Numero; meses_restantes: number | null; aporte_mensal_necessario: Numero;
  media_aporte_3m: Numero; previsao_conclusao: string | null;
};

export async function getSaldoDividas(casaId: string): Promise<SaldoDivida[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vw_saldo_dividas")
    .select("id, credor, tipo_credor, descricao, valor_original, valor_acordo, valor_devido, num_parcelas, parcela_combinada, parcelas_pagas_antes, dia_vencimento, prioridade, acrescimos, total_pago, saldo, quitada, pct_quitado, parcelas_pagas, parcelas_faltam, proxima_parcela, economia")
    .eq("casa_id", casaId)
    .order("quitada").order("prioridade", { nullsFirst: false }).order("credor");
  if (error) throw new Error("Não foi possível carregar as dívidas.");
  return (data ?? []) as SaldoDivida[];
}

export async function getSaldoMetas(casaId: string): Promise<SaldoMeta[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("vw_saldo_metas")
    .select("id, nome, reserva_emergencia, valor_alvo, data_alvo, saldo, falta, pct, meses_restantes, aporte_mensal_necessario, media_aporte_3m, previsao_conclusao")
    .eq("casa_id", casaId)
    .order("reserva_emergencia", { ascending: false }).order("nome");
  if (error) throw new Error("Não foi possível carregar as metas.");
  return (data ?? []) as SaldoMeta[];
}

/** Cadastro das dívidas (para editar). */
export type Divida = {
  id: string; credor: string; tipo_credor: SaldoDivida["tipo_credor"]; descricao: string | null; valor_original: Numero;
  valor_acordo: Numero; data_inicio: string; num_parcelas: number | null; parcela_combinada: Numero;
  parcelas_pagas_antes: number; dia_vencimento: number | null; prioridade: number | null;
};

/** Cadastro das metas (para editar). */
export type Meta = {
  id: string; nome: string; valor_alvo: Numero; data_alvo: string | null; conta_id: string | null; saldo_inicial: Numero;
  reserva_emergencia: boolean; prioridade: number | null;
};

/** Histórico de uma dívida: movimentos (juros, acréscimos, descontos, pagos antes) e pagamentos pela plataforma. */
export type HistoricoDivida = {
  id: string; divida_id: string; data: string; tipo: "juros" | "acrescimo" | "desconto" | "pagamento_anterior" | "pagamento";
  valor: Numero; observacao: string | null; origem: "movimento" | "lancamento";
};

export async function getDividas(casaId: string): Promise<Divida[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("dividas")
    .select("id, credor, tipo_credor, descricao, valor_original, valor_acordo, data_inicio, num_parcelas, parcela_combinada, parcelas_pagas_antes, dia_vencimento, prioridade")
    .eq("casa_id", casaId);
  if (error) throw new Error("Não foi possível carregar as dívidas.");
  return (data ?? []) as Divida[];
}

export async function getMetas(casaId: string): Promise<Meta[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("metas")
    .select("id, nome, valor_alvo, data_alvo, conta_id, saldo_inicial, reserva_emergencia, prioridade")
    .eq("casa_id", casaId);
  if (error) throw new Error("Não foi possível carregar as metas.");
  return (data ?? []) as Meta[];
}

/** Dívidas com a parcela do mês marcada como "Não foi cobrada este mês" (Para confirmar). */
export async function getDividasNaoCobradas(casaId: string, competencia: string): Promise<Set<string>> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("ajustes_mes").select("divida_id")
    .eq("casa_id", casaId).eq("competencia", competencia).eq("nao_cobrada", true).not("divida_id", "is", null);
  if (error) throw new Error("Não foi possível carregar as parcelas não cobradas.");
  return new Set((data ?? []).map((a) => a.divida_id as string));
}

export async function getHistoricoDividas(casaId: string): Promise<HistoricoDivida[]> {
  const supabase = await createClient();
  const [movimentos, pagamentos] = await Promise.all([
    supabase.from("movimentos_divida").select("id, divida_id, data, tipo, valor, observacao").eq("casa_id", casaId),
    supabase.from("lancamentos").select("id, divida_id, data, valor, descricao")
      .eq("casa_id", casaId).eq("tipo", "pagamento_divida").eq("status", "efetivado"),
  ]);
  if (movimentos.error || pagamentos.error) throw new Error("Não foi possível carregar o histórico das dívidas.");
  return [
    ...(movimentos.data ?? []).map((m) => ({ ...m, origem: "movimento" as const }) as HistoricoDivida),
    ...(pagamentos.data ?? []).map((l) => ({
      id: l.id, divida_id: l.divida_id, data: l.data, tipo: "pagamento" as const, valor: l.valor,
      observacao: l.descricao, origem: "lancamento" as const,
    })),
  ].sort((a, b) => b.data.localeCompare(a.data));
}

async function rpcUmaLinha<T>(funcao: string, args: Record<string, unknown>): Promise<T | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc(funcao, args);
  if (error) throw new Error(`Falha ao calcular (${funcao}).`);
  const linhas = (data ?? []) as T[];
  return linhas[0] ?? null;
}

/** C17 · resumo do mês */
export function getResumoMes(casaId: string, competencia: string) {
  return rpcUmaLinha<ResumoMes>("fn_resumo_mes", { p_casa: casaId, p_mes: competencia });
}

/** O resumo (C17) de vários meses, em paralelo: os gráficos de 6 meses de cada tela. */
export function getResumoMeses(casaId: string, competencias: string[]) {
  return Promise.all(competencias.map((c) => getResumoMes(casaId, c)));
}

/** C18 · indicadores do mês */
export function getIndicadores(casaId: string, competencia: string) {
  return rpcUmaLinha<Indicadores>("fn_indicadores", { p_casa: casaId, p_mes: competencia });
}

/** C19 · posição atual */
export function getPosicao(casaId: string) {
  return rpcUmaLinha<Posicao>("fn_posicao", { p_casa: casaId });
}

// ---------------------------------------------------------------- histórico de alterações (RF26)

/**
 * Linhas do audit_log de um mês (horário de São Paulo), mais recentes primeiro. Traz uma a mais que o limite
 * para a tela saber se há mais. A fatura criada sozinha pela compra já fica de fora aqui.
 */
export async function getHistorico(
  casaId: string,
  intervalo: { de: string; ate: string },
  filtro: { usuarioId?: string; tabelas?: readonly string[]; limite: number },
): Promise<RegistroAuditoria[]> {
  const supabase = await createClient();
  let consulta = supabase
    .from("audit_log")
    .select("id, tabela, registro_id, acao, usuario_id, em, antes, depois")
    .eq("casa_id", casaId)
    .gte("em", intervalo.de)
    .lt("em", intervalo.ate)
    .or("tabela.neq.faturas,acao.neq.INSERT");
  if (filtro.usuarioId) consulta = consulta.eq("usuario_id", filtro.usuarioId);
  if (filtro.tabelas?.length) consulta = consulta.in("tabela", [...filtro.tabelas]);
  const { data, error } = await consulta
    .order("em", { ascending: false })
    .order("id", { ascending: false })
    .limit(filtro.limite + 1);
  if (error) throw new Error("Não foi possível carregar o histórico.");
  return (data ?? []) as RegistroAuditoria[];
}

// ---------------------------------------------------------------- primeiros passos (RF05)

/** Quanto já foi cadastrado em cada passo e se o card do Painel foi escondido ("Não mostrar mais"). */
export async function getPrimeirosPassos(casaId: string): Promise<{ ocultosEm: string | null; contagens: Contagens }> {
  const supabase = await createClient();
  const contar = async (tabela: string, filtro?: { coluna: string; valor: string }) => {
    let consulta = supabase.from(tabela).select("*", { count: "exact", head: true }).eq("casa_id", casaId);
    if (filtro) consulta = consulta.eq(filtro.coluna, filtro.valor);
    const { count, error } = await consulta;
    if (error) throw new Error("Não foi possível carregar os primeiros passos.");
    return count ?? 0;
  };
  const [casa, membros, contas, cartoes, categorias, contasFixas, entradas, dividas, metas] = await Promise.all([
    supabase.from("casas").select("primeiros_passos_ocultos_em").eq("id", casaId).maybeSingle(),
    contar("membros"), contar("contas"), contar("cartoes"), contar("categorias"),
    contar("recorrencias", { coluna: "tipo", valor: "despesa" }), contar("recorrencias", { coluna: "tipo", valor: "receita" }),
    contar("dividas"), contar("metas"),
  ]);
  if (casa.error) throw new Error("Não foi possível carregar os primeiros passos.");
  return {
    ocultosEm: (casa.data?.primeiros_passos_ocultos_em as string | null | undefined) ?? null,
    contagens: { membros, contas, cartoes, categorias, contasFixas, entradas, dividas, metas },
  };
}

// ---------------------------------------------------------------- avisos de vencimento

/**
 * Avisos de vencimento de hoje (sino do menu, Painel e /avisos): contas não pagas, faturas em aberto
 * e dívidas sem pagamento no mês, de 30 dias atrás até daqui 5. `cache`: o sino e a página dividem a busca.
 */
export const getAvisos = cache(async (casaId: string, hoje: string): Promise<Aviso[]> => {
  const supabase = await createClient();
  const atual = `${hoje.slice(0, 7)}-01`;
  const meses = [somarMeses(atual, -1), atual, somarMeses(atual, 1)];
  const de = somarDiasISO(hoje, -DIAS_ATRASO), ate = somarDiasISO(hoje, DIAS_ANTES);

  const [contas, faturas, dividas, saldos, pagamentos, ajustes] = await Promise.all([
    Promise.all(meses.map((m) => supabase.rpc("fn_recorrencias_mes", { p_casa: casaId, p_mes: m }))),
    supabase.from("vw_faturas").select("id, cartao, competencia, data_vencimento, falta_pagar")
      .eq("casa_id", casaId).gte("data_vencimento", de).lte("data_vencimento", ate).gt("falta_pagar", 0),
    supabase.from("dividas").select("id, credor, dia_vencimento, data_inicio, parcela_combinada")
      .eq("casa_id", casaId).not("dia_vencimento", "is", null),
    supabase.from("vw_saldo_dividas").select("id, quitada, proxima_parcela").eq("casa_id", casaId),
    supabase.from("lancamentos").select("divida_id, competencia")
      .eq("casa_id", casaId).eq("tipo", "pagamento_divida").eq("status", "efetivado")
      .gte("competencia", meses[0]).lte("competencia", meses[2]),
    supabase.from("ajustes_mes").select("recorrencia_id, divida_id, competencia, nao_cobrada, lembrar_em")
      .eq("casa_id", casaId).gte("competencia", meses[0]).lte("competencia", meses[2]),
  ]);
  if (contas.some((c) => c.error) || faturas.error || dividas.error || saldos.error || pagamentos.error || ajustes.error) {
    throw new Error("Não foi possível carregar os avisos de vencimento.");
  }

  const saldoDe = new Map(((saldos.data ?? []) as { id: string; quitada: boolean; proxima_parcela: Numero }[]).map((d) => [d.id, d]));
  return montarAvisos(aplicarAjustes([
    ...itensContas(contas.flatMap((c) => (c.data ?? []) as Parameters<typeof itensContas>[0])),
    ...itensFaturas((faturas.data ?? []) as Parameters<typeof itensFaturas>[0]),
    ...itensDividas(
      ((dividas.data ?? []) as Omit<Parameters<typeof itensDividas>[0][number], "quitada">[])
        // valor do aviso: a próxima parcela (sem passar do saldo; a última fecha o saldo)
        .map((d) => ({ ...d, quitada: saldoDe.get(d.id)?.quitada ?? false, parcela_combinada: saldoDe.get(d.id)?.proxima_parcela ?? d.parcela_combinada })),
      (pagamentos.data ?? []) as { divida_id: string; competencia: string }[],
      meses,
    ),
  ], (ajustes.data ?? []) as AjusteMes[], hoje), hoje);
});

function somarDiasISO(data: string, n: number): string {
  const [a, m, d] = data.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
