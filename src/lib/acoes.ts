import "server-only";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCasa } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";

/** Estado devolvido pelas Server Actions dos formulários (useActionState). */
export type EstadoForm =
  | {
      erro?: string;
      ok?: string;
      /** excluir falhou porque o registro já é usado: a tela oferece "Desativar" */
      emUso?: boolean;
      /** o que foi digitado, para o formulário não perder os dados quando dá erro */
      valores?: Record<string, string>;
    }
  | undefined;

type ErroBanco = { code?: string; message?: string } | null;

/** Erro do Postgres/PostgREST → mensagem em português. Nunca mostra detalhe técnico. */
export function mensagemErro(error: ErroBanco, duplicado: string): string {
  switch (error?.code) {
    case "23505":
      return duplicado;
    case "P0001": // raise exception das regras do banco: o texto já é para o usuário
      return error.message ?? "Operação não permitida.";
    case "23514":
      if (error.message?.includes("ck_conta_livre_titular")) return "Conta livre precisa de titular.";
      return "Algum valor não é aceito. Confira os campos.";
    case "42501":
      return "Você não tem permissão para isso.";
    default:
      return "Não foi possível salvar. Tente de novo.";
  }
}

/** Tudo o que veio do formulário, como texto (para devolver ao formulário em caso de erro). */
export function valoresDe(formData: FormData): Record<string, string> {
  const valores: Record<string, string> = {};
  formData.forEach((v, k) => {
    if (typeof v === "string" && !k.startsWith("$")) valores[k] = v;
  });
  return valores;
}

export function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

/** Campo de seleção opcional: "" vira null. */
export function opcional(formData: FormData, campo: string): string | null {
  return texto(formData, campo) || null;
}

const idValido = z.uuid();

/** Quais das contas informadas são livres (dinheiro pessoal, fora do pote). */
export async function contasLivres(casaId: string, ids: (string | null)[]): Promise<Set<string>> {
  const validos = ids.filter((id): id is string => Boolean(id));
  if (validos.length === 0) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("contas").select("id").eq("casa_id", casaId).eq("tipo", "livre").in("id", validos);
  return new Set((data ?? []).map((c) => c.id as string));
}

type Gerenciavel = {
  tabela: "contas" | "cartoes" | "categorias";
  campoAtivo: "ativa" | "ativo";
  caminho: string;
  emUso: string;
};

/**
 * Excluir, desativar ou reativar um cadastro (botões com name="acao").
 * Excluir só funciona se ninguém usa o registro (as FKs do banco garantem);
 * se já é usado, devolve emUso para a tela oferecer "Desativar".
 */
export async function gerenciarRegistro(cfg: Gerenciavel, id: string, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!idValido.safeParse(id).success) return { erro: "Registro inválido." };
  const acao = formData.get("acao");
  const supabase = await createClient();

  if (acao === "excluir") {
    const { error } = await supabase.from(cfg.tabela).delete().eq("casa_id", casa.id).eq("id", id);
    if (error?.code === "23503") return { emUso: true, erro: cfg.emUso };
    if (error) return { erro: mensagemErro(error, "") };
    revalidatePath(cfg.caminho);
    return { ok: "Excluído." };
  }

  if (acao === "desativar" || acao === "reativar") {
    const { error } = await supabase
      .from(cfg.tabela)
      .update({ [cfg.campoAtivo]: acao === "reativar" })
      .eq("casa_id", casa.id)
      .eq("id", id);
    if (error) return { erro: mensagemErro(error, "") };
    revalidatePath(cfg.caminho);
    return { ok: acao === "reativar" ? "Reativado." : "Desativado." };
  }

  return { erro: "Ação desconhecida." };
}
