"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { CORES_PESSOA } from "@/components/ui";
import { mensagemErro, type EstadoForm } from "@/lib/acoes";
import { COOKIE_CARTEIRA } from "@/lib/carteira";
import { apagarComprovantes, arquivosDaCasa } from "@/lib/comprovantes";
import { caminhoFotoValido } from "@/lib/imagem";
import { validarSenha } from "@/lib/senha";
import { getCarteiras, getCasa, getPerfil, getUsuario } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";

const CORES = CORES_PESSOA.map((c) => c.valor) as [string, ...string[]];
const UM_ANO = 60 * 60 * 24 * 365;

/** Guarda a carteira ativa. É só uma preferência: o acesso aos dados continua decidido pelo RLS. */
async function ativar(casaId: string) {
  (await cookies()).set(COOKIE_CARTEIRA, casaId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UM_ANO,
  });
}

const nome = (rotulo: string, min = 2, max = 60) =>
  z.string().trim().min(min, rotulo).max(max, `Use até ${max} letras.`);

const novaCarteira = z.object({
  nomeCarteira: nome("Dê um nome para a carteira."),
  cor: z.enum(CORES, "Escolha uma cor."),
  seuNome: nome("Informe seu nome.", 2, 80).optional(),
});

/** Cria uma carteira (quem cria vira admin) e já a deixa ativa. Usada no cadastro inicial e em "Nova carteira". */
export async function criarCarteira(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const usuario = await getUsuario();
  const seuNome = formData.get("seuNome");
  const dados = novaCarteira.safeParse({
    nomeCarteira: formData.get("nomeCarteira"),
    cor: formData.get("cor"),
    seuNome: seuNome === null ? undefined : seuNome,
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message };

  const supabase = await createClient();
  if (dados.data.seuNome) {
    const { error } = await supabase.from("perfis").update({ nome: dados.data.seuNome }).eq("id", usuario.id);
    if (error) return { erro: "Não foi possível salvar seu nome." };
  }

  const { data: casaId, error } = await supabase.rpc("fn_criar_casa", {
    p_nome: dados.data.nomeCarteira,
    p_cor: dados.data.cor,
  });
  if (error || typeof casaId !== "string") return { erro: "Não foi possível criar a carteira." };

  await ativar(casaId);
  revalidatePath("/", "layout");
  redirect("/primeiros-passos?passo=1&bemvindo=1"); // RF05: o assistente começa logo depois de criar a carteira
}

/** Troca a carteira ativa (seletor do menu e lista do Perfil). */
export async function trocarCarteira(formData: FormData): Promise<void> {
  const escolhida = String(formData.get("carteira") ?? "");
  const carteiras = await getCarteiras();
  if (carteiras.some((c) => c.id === escolhida)) await ativar(escolhida);
  revalidatePath("/", "layout");
  redirect("/painel");
}

/**
 * Admin exclui a carteira ativa inteira (fn_excluir_casa confere admin e o nome digitado).
 * Depois vai para outra carteira dele; se não sobrar nenhuma, o getCasa leva ao cadastro inicial.
 */
export async function excluirCarteira(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (casa.papel !== "admin") return { erro: "Só um admin da carteira pode excluí-la." };
  const digitado = String(formData.get("nome") ?? "");
  if (digitado.trim() !== casa.nome.trim()) {
    return { erro: "Digite o nome da carteira exatamente como aparece para confirmar.", valores: { nome: digitado } };
  }

  const supabase = await createClient();
  // Os comprovantes saem antes: depois da exclusão ninguém mais é membro e o Storage não deixaria apagar
  const arquivos = await arquivosDaCasa(supabase, casa.id);
  await apagarComprovantes(supabase, arquivos);
  const { error } = await supabase.rpc("fn_excluir_casa", { p_casa: casa.id, p_nome: digitado });
  if (error) return { erro: mensagemErro(error, "Não foi possível excluir a carteira."), valores: { nome: digitado } };

  const outra = (await getCarteiras())[0];
  if (outra) await ativar(outra.id);
  else (await cookies()).delete(COOKIE_CARTEIRA);
  revalidatePath("/", "layout");
  redirect("/painel");
}

const PAPEIS = ["admin", "membro"] as const;

/** Admin promove ou rebaixa alguém. O banco impede que a carteira fique sem admin. */
export async function definirPapel(usuarioId: string, papel: (typeof PAPEIS)[number]): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (casa.papel !== "admin") return { erro: "Só um admin da carteira pode mudar papéis." };
  if (!z.uuid().safeParse(usuarioId).success || !PAPEIS.includes(papel)) return { erro: "Pedido inválido." };

  const supabase = await createClient();
  const { error } = await supabase.rpc("fn_definir_papel", { p_casa: casa.id, p_usuario: usuarioId, p_papel: papel });
  if (error) return { erro: mensagemErro(error, "Não foi possível mudar o papel.") };

  revalidatePath("/", "layout");
  return { ok: papel === "admin" ? "Agora é admin." : "Agora é membro." };
}

/** Admin remove alguém da carteira (inclusive a si mesmo, se houver outro admin). */
export async function removerMembro(usuarioId: string): Promise<EstadoForm> {
  const [casa, usuario] = await Promise.all([getCasa(), getUsuario()]);
  if (casa.papel !== "admin") return { erro: "Só um admin da carteira pode remover pessoas." };
  if (!z.uuid().safeParse(usuarioId).success) return { erro: "Pedido inválido." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("membros")
    .delete()
    .eq("casa_id", casa.id)
    .eq("usuario_id", usuarioId)
    .select("usuario_id");
  if (error?.code === "23503") {
    return { erro: "Essa pessoa é titular de contas ou cartões, ou tem compras e planejamento nesta carteira. Não dá para remover sem perder o histórico." };
  }
  if (error) return { erro: mensagemErro(error, "Não foi possível remover.") };
  if (!data?.length) return { erro: "Não foi possível remover." };

  revalidatePath("/", "layout");
  if (usuarioId === usuario.id) redirect("/painel"); // saiu da carteira ativa: volta para outra
  return { ok: "Pessoa removida da carteira." };
}

/** Cada um muda só o próprio nome (RLS: alterar_proprio_perfil). */
export async function salvarNome(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const usuario = await getUsuario();
  const dados = nome("Informe seu nome completo.", 2, 80).safeParse(String(formData.get("nome") ?? "").replace(/\s+/g, " "));
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores: { nome: String(formData.get("nome") ?? "") } };

  const supabase = await createClient();
  const { error } = await supabase.from("perfis").update({ nome: dados.data }).eq("id", usuario.id);
  if (error) return { erro: "Não foi possível salvar o nome." };

  revalidatePath("/", "layout");
  return { ok: "Nome salvo!" };
}

export async function trocarSenha(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await getUsuario();
  const senha = String(formData.get("senha") ?? "");
  const problema = validarSenha(senha);
  if (problema) return { erro: problema };
  if (senha !== String(formData.get("confirmar") ?? "")) return { erro: "As duas senhas não são iguais." };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: senha });
  if (error?.code === "same_password") return { erro: "A nova senha precisa ser diferente da atual." };
  if (error?.code === "weak_password") return { erro: "Senha fraca ou já vazada na internet. Escolha outra." };
  if (error) return { erro: "Não foi possível trocar a senha. Saia, entre de novo e tente outra vez." };
  return { ok: "Senha trocada!" };
}

/**
 * Depois que o navegador enviou a foto para o Storage (RLS: só na própria pasta), grava no perfil
 * e apaga a foto anterior.
 */
export async function salvarFoto(caminho: string): Promise<EstadoForm> {
  const perfil = await getPerfil();
  if (!caminhoFotoValido(perfil.id, caminho)) return { erro: "Foto inválida." };

  const supabase = await createClient();
  const { error } = await supabase.from("perfis").update({ avatar_path: caminho }).eq("id", perfil.id);
  if (error) return { erro: "Não foi possível salvar a foto." };
  if (perfil.avatar_path && perfil.avatar_path !== caminho) {
    await supabase.storage.from("avatares").remove([perfil.avatar_path]); // se falhar, só sobra um arquivo antigo
  }

  revalidatePath("/", "layout");
  return { ok: "Foto atualizada!" };
}

/** Volta para as iniciais e apaga a foto do Storage. */
export async function removerFoto(): Promise<EstadoForm> {
  const perfil = await getPerfil();
  if (!perfil.avatar_path) return { ok: "Você já está sem foto." };

  const supabase = await createClient();
  const { error } = await supabase.from("perfis").update({ avatar_path: null }).eq("id", perfil.id);
  if (error) return { erro: "Não foi possível remover a foto." };
  await supabase.storage.from("avatares").remove([perfil.avatar_path]);

  revalidatePath("/", "layout");
  return { ok: "Foto removida." };
}
