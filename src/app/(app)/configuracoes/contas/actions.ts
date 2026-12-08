"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gerenciarRegistro, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { lerValorBR } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const CAMINHO = "/configuracoes/contas";

const esquema = z
  .object({
    id: z.uuid().nullable(),
    nome: z.string().min(1, "Informe o nome da conta.").max(60, "Nome muito longo (máx. 60)."),
    tipo: z.enum(["corrente", "poupanca", "carteira", "investimento", "livre"], "Escolha o tipo da conta."),
    instituicao: z.string().max(60, "Instituição muito longa (máx. 60).").nullable(),
    titular_id: z.uuid("Titular inválido.").nullable(),
    saldo_inicial: z.number("Saldo inicial inválido. Use o formato 1.234,56."),
    data_saldo_inicial: z.iso.date("Informe a data do saldo inicial."),
  })
  .refine((d) => d.tipo !== "livre" || d.titular_id, { message: "Conta livre precisa de titular." });

export async function salvarConta(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const saldoTexto = texto(formData, "saldo_inicial");

  const dados = esquema.safeParse({
    id: opcional(formData, "id"),
    nome: texto(formData, "nome"),
    tipo: formData.get("tipo"),
    instituicao: opcional(formData, "instituicao"),
    titular_id: opcional(formData, "titular_id"),
    saldo_inicial: saldoTexto === "" ? 0 : lerValorBR(saldoTexto),
    data_saldo_inicial: texto(formData, "data_saldo_inicial"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };

  const { id, ...campos } = dados.data;
  // Conta livre não tem saldo controlado pelo casal (C05): o saldo inicial não é usado.
  const registro = { ...campos, saldo_inicial: campos.tipo === "livre" ? 0 : campos.saldo_inicial };

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("contas").update(registro).eq("casa_id", casa.id).eq("id", id)
    : await supabase.from("contas").insert({ ...registro, casa_id: casa.id });
  if (error) return { erro: mensagemErro(error, "Já existe uma conta com esse nome e esse titular."), valores };

  revalidatePath(CAMINHO);
  return { ok: id ? "Conta atualizada!" : "Conta criada!" };
}

export async function gerenciarConta(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return gerenciarRegistro(
    {
      tabela: "contas",
      campoAtivo: "ativa",
      caminho: CAMINHO,
      emUso: "Esta conta já tem lançamentos ou é usada por um cartão ou conta fixa, então não pode ser excluída. Você pode desativá-la.",
    },
    id,
    formData,
  );
}
