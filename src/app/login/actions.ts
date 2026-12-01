"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { validarSenha } from "@/lib/senha";
import { createClient } from "@/lib/supabase/server";

export type EstadoLogin = { erro?: string; ok?: string } | undefined;

const email = z.email("Informe um e-mail válido.");

function lerEmail(formData: FormData) {
  return email.safeParse(String(formData.get("email") ?? "").trim().toLowerCase());
}

/** Endereço do site que fez o pedido (local, rede ou Vercel), para os links enviados por e-mail. */
async function origem() {
  return (await headers()).get("origin") ?? "";
}

export async function entrar(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const dados = lerEmail(formData);
  if (!dados.success) return { erro: dados.error.issues[0]?.message };
  // Sem a regra de senha aqui: senhas antigas continuam valendo até serem trocadas.
  const senha = String(formData.get("senha") ?? "");
  if (!senha) return { erro: "Informe a senha." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: dados.data, password: senha });
  // Mensagem genérica: não revela se o e-mail existe.
  if (error) return { erro: "E-mail ou senha inválidos (ou e-mail ainda não confirmado)." };

  redirect("/painel");
}

const nomeCompleto = z.string().trim().min(2, "Informe seu nome completo.").max(80, "Nome muito longo (até 80 letras).");

export async function criarConta(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const nome = nomeCompleto.safeParse(String(formData.get("nome") ?? "").replace(/\s+/g, " "));
  if (!nome.success) return { erro: nome.error.issues[0]?.message };
  const dados = lerEmail(formData);
  if (!dados.success) return { erro: dados.error.issues[0]?.message };
  const senha = String(formData.get("senha") ?? "");
  const problema = validarSenha(senha);
  if (problema) return { erro: problema };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: dados.data,
    password: senha,
    // O banco cria o perfil com esse nome (fn_novo_usuario lê raw_user_meta_data.nome)
    options: { emailRedirectTo: `${await origem()}/auth/confirm?next=/onboarding`, data: { nome: nome.data } },
  });
  if (error?.code === "weak_password") return { erro: "Senha fraca ou já vazada na internet. Escolha outra." };
  if (error?.code === "over_email_send_rate_limit") return { erro: "Muitas tentativas seguidas. Espere um minuto e tente de novo." };
  if (error) return { erro: "Não foi possível criar a conta. Verifique se os cadastros estão liberados no Supabase." };

  // Com confirmação de e-mail ligada, ainda não há sessão.
  if (!data.session) return { ok: "Conta criada! Confirme pelo link enviado ao seu e-mail e depois entre." };
  redirect("/onboarding");
}

/**
 * "Esqueci minha senha": manda o link de recuperação. O link volta por /auth/confirm (PKCE),
 * que abre a sessão e leva para /nova-senha. Precisa abrir no mesmo navegador em que foi pedido.
 */
export async function pedirRecuperacao(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const dados = lerEmail(formData);
  if (!dados.success) return { erro: dados.error.issues[0]?.message };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(dados.data, {
    redirectTo: `${await origem()}/auth/confirm?next=/nova-senha`,
  });
  if (error?.code === "over_email_send_rate_limit" || error?.status === 429) {
    return { erro: "Um link acabou de ser enviado. Espere um minuto antes de pedir outro." };
  }
  // Mesma resposta exista ou não a conta: não revela quais e-mails estão cadastrados.
  return {
    ok: "Se esse e-mail tiver conta, enviamos um link para criar uma senha nova. Abra o link neste mesmo navegador. Confira também o spam.",
  };
}

/** Define a senha nova depois do link de recuperação (a sessão já foi aberta pelo /auth/confirm). */
export async function definirNovaSenha(_estado: EstadoLogin, formData: FormData): Promise<EstadoLogin> {
  const senha = String(formData.get("senha") ?? "");
  const problema = validarSenha(senha);
  if (problema) return { erro: problema };
  if (senha !== String(formData.get("confirmar") ?? "")) return { erro: "As duas senhas não são iguais." };

  const supabase = await createClient();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) return { erro: "O link expirou. Peça um novo em “Esqueci minha senha”." };

  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error?.code === "same_password") return { erro: "A nova senha precisa ser diferente da anterior." };
  if (error?.code === "weak_password") return { erro: "Senha fraca ou já vazada na internet. Escolha outra." };
  if (error) return { erro: "Não foi possível salvar a senha. Peça um novo link e tente de novo." };

  redirect("/painel");
}

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
