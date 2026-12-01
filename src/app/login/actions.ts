"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type EstadoLogin = { erro?: string; ok?: string } | undefined;

const credenciais = z.object({
  email: z.email("Informe um e-mail válido."),
  senha: z.string().min(8, "A senha precisa ter pelo menos 8 caracteres."),
});

function ler(formData: FormData) {
  return credenciais.safeParse({
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    senha: String(formData.get("senha") ?? ""),
  });
}

export async function entrar(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const dados = ler(formData);
  if (!dados.success) return { erro: dados.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: dados.data.email,
    password: dados.data.senha,
  });
  // Mensagem genérica: não revela se o e-mail existe.
  if (error) return { erro: "E-mail ou senha inválidos (ou e-mail ainda não confirmado)." };

  redirect("/painel");
}

const nomeCompleto = z.string().trim().min(2, "Informe seu nome completo.").max(80, "Nome muito longo (até 80 letras).");

export async function criarConta(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const nome = nomeCompleto.safeParse(String(formData.get("nome") ?? "").replace(/\s+/g, " "));
  if (!nome.success) return { erro: nome.error.issues[0]?.message };
  const dados = ler(formData);
  if (!dados.success) return { erro: dados.error.issues[0]?.message };

  const origem = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: dados.data.email,
    password: dados.data.senha,
    // O banco cria o perfil com esse nome (fn_novo_usuario lê raw_user_meta_data.nome)
    options: { emailRedirectTo: `${origem}/auth/confirm?next=/onboarding`, data: { nome: nome.data } },
  });
  if (error) return { erro: "Não foi possível criar a conta. Verifique se os cadastros estão liberados no Supabase." };

  // Com confirmação de e-mail ligada, ainda não há sessão.
  if (!data.session) return { ok: "Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre." };
  redirect("/onboarding");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
