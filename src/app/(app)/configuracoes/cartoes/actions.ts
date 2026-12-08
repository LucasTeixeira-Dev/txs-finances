"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gerenciarRegistro, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { lerValorBR } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const CAMINHO = "/configuracoes/cartoes";

const dia = (rotulo: string) =>
  z.coerce.number(`Escolha o dia de ${rotulo}.`).int().min(1, `Dia de ${rotulo} inválido.`).max(31, `Dia de ${rotulo} inválido.`);

const esquema = z.object({
  id: z.uuid().nullable(),
  nome: z.string().min(1, "Informe o nome do cartão.").max(60, "Nome muito longo (máx. 60)."),
  instituicao: z.string().max(60, "Instituição muito longa (máx. 60).").nullable(),
  titular_id: z.uuid("Titular inválido.").nullable(),
  limite: z.number("Limite inválido. Use o formato 1.234,56.").min(0, "O limite não pode ser negativo.").nullable(),
  dia_fechamento: dia("fechamento"),
  dia_vencimento: dia("vencimento"),
  conta_pagamento_id: z.uuid("Conta de pagamento inválida.").nullable(),
});

export async function salvarCartao(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const limiteTexto = texto(formData, "limite");

  const dados = esquema.safeParse({
    id: opcional(formData, "id"),
    nome: texto(formData, "nome"),
    instituicao: opcional(formData, "instituicao"),
    titular_id: opcional(formData, "titular_id"),
    limite: limiteTexto === "" ? null : (lerValorBR(limiteTexto) ?? Number.NaN),
    dia_fechamento: texto(formData, "dia_fechamento"),
    dia_vencimento: texto(formData, "dia_vencimento"),
    conta_pagamento_id: opcional(formData, "conta_pagamento_id"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };

  const { id, ...registro } = dados.data;
  const supabase = await createClient();
  // Fechamento e vencimento de cartão com compras: o banco bloqueia (tg_cartao_dias) e a mensagem vem pronta.
  const { error } = id
    ? await supabase.from("cartoes").update(registro).eq("casa_id", casa.id).eq("id", id)
    : await supabase.from("cartoes").insert({ ...registro, casa_id: casa.id });
  if (error) return { erro: mensagemErro(error, "Já existe um cartão com esse nome e esse titular."), valores };

  revalidatePath(CAMINHO);
  return { ok: id ? "Cartão atualizado!" : "Cartão criado!" };
}

export async function gerenciarCartao(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return gerenciarRegistro(
    {
      tabela: "cartoes",
      campoAtivo: "ativo",
      caminho: CAMINHO,
      emUso: "Este cartão já tem compras, faturas ou contas a pagar, então não pode ser excluído. Você pode desativá-lo.",
    },
    id,
    formData,
  );
}
