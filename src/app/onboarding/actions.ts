"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getUsuario } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";
import { CORES_PESSOA } from "@/components/ui";

export type EstadoForm = { erro?: string; ok?: string } | undefined;

const CORES = CORES_PESSOA.map((c) => c.valor) as [string, ...string[]];

const novaCasa = z.object({
  nomeCasa: z.string().trim().min(2, "Dê um nome para a casa.").max(60),
  seuNome: z.string().trim().min(2, "Informe como você quer ser chamado.").max(40),
  cor: z.enum(CORES, "Escolha uma cor."),
});

export async function criarCasa(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const usuario = await getUsuario();
  const dados = novaCasa.safeParse({
    nomeCasa: formData.get("nomeCasa"),
    seuNome: formData.get("seuNome"),
    cor: formData.get("cor"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message };

  const supabase = await createClient();

  const { error: erroPerfil } = await supabase
    .from("perfis")
    .update({ nome: dados.data.seuNome })
    .eq("id", usuario.id);
  if (erroPerfil) return { erro: "Não foi possível salvar seu nome." };

  const { error } = await supabase.rpc("fn_criar_casa", { p_nome: dados.data.nomeCasa, p_cor: dados.data.cor });
  if (error) return { erro: "Não foi possível criar a casa." };

  redirect("/configuracoes?bemvindo=1");
}
