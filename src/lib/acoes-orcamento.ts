"use server";

/**
 * Planejado do orçamento (C16), editado tanto na aba Orçamento quanto em Gastos mensais (RF18j).
 * Valor vazio = volta ao padrão do bloco (ex.: soma das contas fixas da categoria).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mensagemErro, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { lerValorBR } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Alvo = "categoria" | "divida" | "meta" | "livre";
const COLUNA: Record<Alvo, "categoria_id" | "divida_id" | "meta_id" | "membro_id"> = {
  categoria: "categoria_id",
  divida: "divida_id",
  meta: "meta_id",
  livre: "membro_id",
};

export async function definirPlanejado(
  alvo: Alvo, refId: string, competencia: string, _estado: EstadoForm, formData: FormData,
): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!(alvo in COLUNA) || !z.uuid().safeParse(refId).success || !z.iso.date().safeParse(competencia).success) {
    return { erro: "Item inválido.", valores };
  }
  const textoValor = texto(formData, "valor");
  const valor = textoValor === "" ? null : lerValorBR(textoValor);
  if (textoValor !== "" && (valor === null || valor < 0)) return { erro: "Valor inválido. Use o formato 1.234,56.", valores };

  const supabase = await createClient();
  const coluna = COLUNA[alvo];
  const { data: atual } = await supabase.from("orcamento_itens").select("id")
    .eq("casa_id", casa.id).eq("competencia", competencia).eq("alvo", alvo).eq(coluna, refId).maybeSingle();

  let error;
  if (valor === null) {
    if (atual) ({ error } = await supabase.from("orcamento_itens").delete().eq("casa_id", casa.id).eq("id", atual.id));
  } else if (atual) {
    ({ error } = await supabase.from("orcamento_itens").update({ valor_planejado: valor }).eq("casa_id", casa.id).eq("id", atual.id));
  } else {
    ({ error } = await supabase.from("orcamento_itens")
      .insert({ casa_id: casa.id, competencia, alvo, [coluna]: refId, valor_planejado: valor }));
  }
  if (error) return { erro: mensagemErro(error, "Esse planejado já existe."), valores };

  revalidatePath("/", "layout");
  return { ok: valor === null ? "Voltou ao planejado padrão." : "Planejado salvo!" };
}

/** Planejar um item que ainda não aparece no orçamento do mês (o select manda "alvo:id"). */
export async function planejarItem(competencia: string, estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const [alvo, refId] = texto(formData, "item").split(":");
  if (!alvo || !refId || !(alvo in COLUNA)) return { erro: "Escolha o item.", valores: valoresDe(formData) };
  if (texto(formData, "valor") === "") return { erro: "Informe o valor planejado.", valores: valoresDe(formData) };
  return definirPlanejado(alvo as Alvo, refId, competencia, estado, formData);
}

/** RF21 · "Copiar do mês anterior": ação manual; nunca sobrescreve o que já foi planejado no mês. */
export async function copiarOrcamento(competencia: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.iso.date().safeParse(competencia).success) return { erro: "Mês inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("fn_copiar_orcamento", { p_casa: casa.id, p_mes: competencia });
  if (error) return { erro: mensagemErro(error, "") };
  revalidatePath("/", "layout");
  const copiados = Number(data ?? 0);
  return copiados > 0
    ? { ok: `${copiados} ${copiados === 1 ? "item copiado" : "itens copiados"} do mês anterior.` }
    : { ok: "Nada para copiar: o mês anterior não tem orçamento ou tudo já foi planejado neste mês." };
}
