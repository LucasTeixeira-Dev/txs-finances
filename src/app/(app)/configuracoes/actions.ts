"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CORES_PESSOA } from "@/components/ui";
import { getCasa } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";

export type EstadoForm = { erro?: string; ok?: string } | undefined;

const CORES = CORES_PESSOA.map((c) => c.valor) as [string, ...string[]];

const novoMembro = z.object({
  email: z.email("Informe um e-mail válido."),
  cor: z.enum(CORES, "Escolha uma cor."),
});

export async function adicionarMembro(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (casa.papel !== "admin") return { erro: "Só um admin da carteira pode adicionar membros." };

  const dados = novoMembro.safeParse({
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    cor: formData.get("cor"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase.rpc("fn_adicionar_membro", {
    p_casa: casa.id,
    p_email: dados.data.email,
    p_cor: dados.data.cor,
  });

  if (error) {
    if (error.code === "23505") return { erro: "Essa cor já é de outra pessoa da carteira." };
    if (error.message.includes("não encontrado")) {
      return { erro: "Esse e-mail ainda não tem conta. Peça para a pessoa criar a conta primeiro." };
    }
    return { erro: "Não foi possível adicionar o membro." };
  }

  revalidatePath("/configuracoes");
  return { ok: "Membro adicionado! Se já estiver logada, a pessoa só precisa recarregar a página." };
}
