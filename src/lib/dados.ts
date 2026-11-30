import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * Camada de acesso a dados (DAL).
 * Toda leitura passa por aqui, sempre com a sessão do usuário: o RLS do banco
 * garante que cada um só enxerga a própria casa.
 */

export type Numero = number | string | null;

export type Usuario = { id: string; email: string | null };

export type Membro = {
  casa_id: string;
  usuario_id: string;
  papel: "admin" | "membro";
  cor: string;
  nome: string;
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

/** Casa do usuário, ou null se ele ainda não participa de nenhuma. */
export async function getCasaOuNull(): Promise<Casa | null> {
  const usuario = await getUsuario();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("membros")
    .select("papel, cor, casas ( id, nome )")
    .eq("usuario_id", usuario.id)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar a casa.");
  if (!data) return null;
  const casa = data.casas as unknown as { id: string; nome: string };
  return { id: casa.id, nome: casa.nome, papel: data.papel, cor: data.cor };
}

/** Casa do usuário ou redireciona para o cadastro inicial. */
export async function getCasa(): Promise<Casa> {
  const casa = await getCasaOuNull();
  if (!casa) redirect("/onboarding");
  return casa;
}

export async function getMembros(casaId: string): Promise<Membro[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("membros")
    .select("casa_id, usuario_id, papel, cor, perfis ( nome )")
    .eq("casa_id", casaId)
    .order("criado_em", { ascending: true });
  if (error) throw new Error("Não foi possível carregar os membros.");
  return (data ?? []).map((m) => ({
    casa_id: m.casa_id,
    usuario_id: m.usuario_id,
    papel: m.papel,
    cor: m.cor,
    nome: (m.perfis as unknown as { nome: string } | null)?.nome ?? "—",
  }));
}

// ---------------------------------------------------------------- cadastros (etapa 2)

export type TipoConta = "corrente" | "poupanca" | "carteira" | "investimento" | "livre";

export type Conta = {
  id: string; nome: string; tipo: TipoConta; instituicao: string | null; titular_id: string | null;
  saldo_inicial: Numero; data_saldo_inicial: string; ativa: boolean;
  /** C05 · calculado pela vw_saldo_contas (null em conta livre) */
  saldo: Numero;
};

export type Cartao = {
  id: string; nome: string; instituicao: string | null; titular_id: string | null; limite: Numero;
  dia_fechamento: number; dia_vencimento: number; conta_pagamento_id: string | null; ativo: boolean;
  tem_compras: boolean;
  /** C08 · calculados pela vw_limite_cartoes */
  usado: Numero; disponivel: Numero; pct_usado: Numero;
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
    supabase.from("vw_saldo_contas").select("id, saldo").eq("casa_id", casaId),
  ]);
  if (contas.error || saldos.error) throw new Error("Não foi possível carregar as contas.");
  const saldoPorId = new Map((saldos.data ?? []).map((s) => [s.id as string, s.saldo as Numero]));
  return (contas.data ?? []).map((c) => ({ ...c, saldo: saldoPorId.get(c.id) ?? null }) as Conta);
}

export async function getCartoes(casaId: string): Promise<Cartao[]> {
  const supabase = await createClient();
  const [cartoes, limites] = await Promise.all([
    supabase.from("cartoes")
      .select("id, nome, instituicao, titular_id, limite, dia_fechamento, dia_vencimento, conta_pagamento_id, ativo, compras_cartao(count)")
      .eq("casa_id", casaId).order("nome"),
    supabase.from("vw_limite_cartoes").select("id, usado, disponivel, pct_usado").eq("casa_id", casaId),
  ]);
  if (cartoes.error || limites.error) throw new Error("Não foi possível carregar os cartões.");
  const limitePorId = new Map((limites.data ?? []).map((l) => [l.id as string, l]));
  return (cartoes.data ?? []).map(({ compras_cartao, ...k }) => {
    const l = limitePorId.get(k.id);
    const compras = (compras_cartao as unknown as { count: number }[] | null)?.[0]?.count ?? 0;
    return { ...k, tem_compras: compras > 0, usado: l?.usado ?? null, disponivel: l?.disponivel ?? null, pct_usado: l?.pct_usado ?? null } as Cartao;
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

/** C18 · indicadores do mês */
export function getIndicadores(casaId: string, competencia: string) {
  return rpcUmaLinha<Indicadores>("fn_indicadores", { p_casa: casaId, p_mes: competencia });
}

/** C19 · posição atual */
export function getPosicao(casaId: string) {
  return rpcUmaLinha<Posicao>("fn_posicao", { p_casa: casaId });
}
