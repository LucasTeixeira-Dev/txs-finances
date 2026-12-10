"use server";

/**
 * "Para confirmar" (avisos de contas a pagar e parcelas de dívida): o "Não confirmar" leva a
 * "Não foi cobrada este mês" (sai do mês, do planejado e do disponível) ou "Lembrar amanhã"
 * (o aviso some até amanhã). Os dois ficam na tabela ajustes_mes, uma linha por item e mês.
 * O "Confirmar pagamento" usa as ações de sempre: pagarRecorrencia e pagarDivida.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { mensagemErro, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { hojeISO } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type Alvo = "conta" | "divida";

const entrada = z.object({
  alvo: z.enum(["conta", "divida"]),
  id: z.uuid(),
  competencia: z.iso.date().refine((d) => d.endsWith("-01"), "Mês inválido."),
});

function amanha(hoje: string): string {
  const [a, m, d] = hoje.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Grava (ou atualiza) a marcação do item naquele mês. */
async function marcar(alvo: Alvo, id: string, competencia: string, campos: { nao_cobrada?: boolean; lembrar_em?: string }): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const dados = entrada.safeParse({ alvo, id, competencia });
  if (!dados.success) return { erro: "Item inválido." };
  const coluna = alvo === "conta" ? "recorrencia_id" : "divida_id";
  const supabase = await createClient();
  // RLS + FK (casa_id, id) garantem que a conta ou a dívida é desta carteira
  const { error } = await supabase
    .from("ajustes_mes")
    .upsert({ casa_id: casa.id, [coluna]: id, competencia, ...campos }, { onConflict: `${coluna},competencia` });
  if (error) return { erro: mensagemErro(error, "") };
  revalidatePath("/", "layout"); // avisos, Início, Contas do mês e Planejamento
  return { ok: "Pronto!" };
}

/** "Não foi cobrada este mês": sai do mês, dos avisos, do planejado e do disponível. */
export async function marcarNaoCobrada(alvo: Alvo, id: string, competencia: string): Promise<EstadoForm> {
  return marcar(alvo, id, competencia, { nao_cobrada: true });
}

/** "Lembrar amanhã": o aviso some até amanhã (vale para a carteira toda). */
export async function lembrarAmanha(alvo: Alvo, id: string, competencia: string): Promise<EstadoForm> {
  return marcar(alvo, id, competencia, { lembrar_em: amanha(hojeISO()) });
}

/** Desfaz o "Não foi cobrada este mês" (Contas do mês): a conta volta a contar no mês. */
export async function desfazerNaoCobrada(alvo: Alvo, id: string, competencia: string): Promise<EstadoForm> {
  return marcar(alvo, id, competencia, { nao_cobrada: false });
}
