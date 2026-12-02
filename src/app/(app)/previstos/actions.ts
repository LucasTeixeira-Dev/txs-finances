"use server";

/**
 * Previstos (caixinhas): gasto previsto por mês numa categoria de despesa.
 * O cálculo da caixinha (aporte, acumulado, gasto, estouro) fica no banco (fn_previstos_mes, C23).
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { lerValorBR, mesDeCampo } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

function atualizarTelas() {
  revalidatePath("/", "layout"); // Previstos, Orçamento, Gastos mensais e Painel usam a caixinha
}

const novo = z.object({
  categoria_id: z.uuid("Escolha a categoria."),
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  inicio_mes: z.iso.date("Informe o mês de início."),
});

export async function criarPrevisto(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const dados = novo.safeParse({
    categoria_id: opcional(formData, "categoria_id"),
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    inicio_mes: mesDeCampo(texto(formData, "inicio_mes")) ?? "",
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };

  const supabase = await createClient();
  const { error } = await supabase.from("previstos").insert({ casa_id: casa.id, ...dados.data });
  if (error) return { erro: mensagemErro(error, "Já existe um previsto nessa categoria."), valores };
  atualizarTelas();
  return { ok: "Previsto cadastrado!" };
}

export async function reajustarPrevisto(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await getCasa();
  const valores = valoresDe(formData);
  if (!uuid.safeParse(id).success) return { erro: "Previsto inválido.", valores };
  const valor = lerValorBR(texto(formData, "valor"));
  const mes = mesDeCampo(texto(formData, "mes"));
  if (valor === null || valor <= 0) return { erro: "Informe um valor maior que zero.", valores };
  if (!mes) return { erro: "Informe a partir de qual mês.", valores };

  const supabase = await createClient();
  // fn_reajustar_previsto encerra a versão antiga e cria a nova numa transação; a caixinha continua
  const { error } = await supabase.rpc("fn_reajustar_previsto", { p_previsto: id, p_mes: mes, p_valor: valor });
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Novo valor salvo!" };
}

/** Encerra no último mês escolhido. Antes do início, o previsto nunca valeu: sai de vez. */
export async function encerrarPrevisto(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa();
  const valores = valoresDe(formData);
  if (!uuid.safeParse(id).success) return { erro: "Previsto inválido.", valores };
  const ultimo = mesDeCampo(texto(formData, "ultimo_mes"));
  if (!ultimo) return { erro: "Informe o último mês do previsto.", valores };

  const supabase = await createClient();
  const { data: atual } = await supabase.from("previstos").select("inicio_mes")
    .eq("casa_id", casa.id).eq("id", id).maybeSingle();
  if (!atual) return { erro: "Previsto não encontrado.", valores };

  const { error } = ultimo < atual.inicio_mes
    ? await supabase.from("previstos").delete().eq("casa_id", casa.id).eq("id", id)
    : await supabase.from("previstos").update({ fim_mes: ultimo }).eq("casa_id", casa.id).eq("id", id);
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Previsto encerrado. O que sobrou na caixinha volta para o pote." };
}
