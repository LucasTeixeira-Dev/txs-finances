"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contasLivres, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { lerValorBR } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

function atualizarTelas() {
  revalidatePath("/", "layout"); // Dívidas, Planejamento e Início
}

/** Campo numérico opcional: vazio = null; inválido = NaN (o Zod recusa). */
function numeroOpcional(formData: FormData, campo: string): number | null {
  const t = texto(formData, campo);
  return t === "" ? null : (lerValorBR(t) ?? Number.NaN);
}

// ---------------------------------------------------------------- cadastro (RF19)

const divida = z.object({
  id: z.uuid().nullable(),
  credor: z.string().min(1, "Informe para quem é a dívida.").max(80, "Nome muito longo (máx. 80)."),
  tipo_credor: z.enum(["pessoa", "governo", "banco", "empresa", "outro"], "Escolha o tipo de credor."),
  descricao: z.string().max(200, "Descrição muito longa (máx. 200).").nullable(),
  valor_original: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data_inicio: z.iso.date("Informe a data de início."),
  taxa_juros_mensal: z.number("Taxa inválida. Ex.: 2,5").min(0, "A taxa não pode ser negativa.").max(100, "Taxa muito alta.").nullable(),
  parcela_combinada: z.number("Parcela inválida. Use o formato 1.234,56.").positive("A parcela precisa ser maior que zero.").nullable(),
  dia_vencimento: z.number().int().min(1, "Dia inválido.").max(31, "Dia inválido.").nullable(),
  prioridade: z.number().int().min(1, "Prioridade mínima é 1.").max(99, "Prioridade máxima é 99.").nullable(),
});

export async function salvarDivida(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const dados = divida.safeParse({
    id: opcional(formData, "id"),
    credor: texto(formData, "credor"),
    tipo_credor: formData.get("tipo_credor"),
    descricao: opcional(formData, "descricao"),
    valor_original: lerValorBR(texto(formData, "valor_original")) ?? Number.NaN,
    data_inicio: texto(formData, "data_inicio"),
    taxa_juros_mensal: numeroOpcional(formData, "taxa_juros_mensal"),
    parcela_combinada: numeroOpcional(formData, "parcela_combinada"),
    dia_vencimento: numeroOpcional(formData, "dia_vencimento"),
    prioridade: numeroOpcional(formData, "prioridade"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const { id, ...registro } = dados.data;

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("dividas").update(registro).eq("casa_id", casa.id).eq("id", id)
    : await supabase.from("dividas").insert({ ...registro, casa_id: casa.id });
  if (error) return { erro: mensagemErro(error, "Essa dívida já existe."), valores };
  atualizarTelas();
  return { ok: id ? "Dívida atualizada!" : "Dívida cadastrada!" };
}

export async function excluirDivida(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Dívida inválida." };
  const supabase = await createClient();
  const { error } = await supabase.from("dividas").delete().eq("casa_id", casa.id).eq("id", id);
  if (error?.code === "23503") {
    return { erro: "Esta dívida já tem pagamentos lançados ou está no orçamento, então não pode ser excluída. Quitada, ela vai para o fim da lista." };
  }
  if (error) return { erro: mensagemErro(error, "") };
  atualizarTelas();
  return { ok: "Dívida excluída." };
}

// ---------------------------------------------------------------- pagar (não é despesa)

const pagamento = z.object({
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data: z.iso.date("Informe a data do pagamento."),
  conta_id: z.uuid("Escolha a conta de onde saiu."),
  descricao: z.string().min(1, "Informe a descrição.").max(120, "Descrição muito longa (máx. 120)."),
});

export async function pagarDivida(dividaId: string, descricaoPadrao: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!z.uuid().safeParse(dividaId).success) return { erro: "Dívida inválida.", valores };
  const dados = pagamento.safeParse({
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    data: texto(formData, "data"),
    conta_id: opcional(formData, "conta_id"),
    descricao: texto(formData, "descricao") || descricaoPadrao,
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const d = dados.data;
  if ((await contasLivres(casa.id, [d.conta_id])).has(d.conta_id)) {
    return { erro: "A dívida é paga por uma conta do pote, não pela conta livre.", valores };
  }
  // Confirmar a parcela pelo aviso manda o mês dela (paga em outro mês, continua sendo a parcela daquele mês)
  const competencia = opcional(formData, "competencia");
  if (competencia !== null && !/^\d{4}-\d{2}-01$/.test(competencia)) return { erro: "Mês inválido.", valores };
  const supabase = await createClient();
  const { error } = await supabase.from("lancamentos").insert({
    casa_id: casa.id, tipo: "pagamento_divida", descricao: d.descricao, valor: d.valor, data: d.data,
    conta_origem_id: d.conta_id, divida_id: dividaId, ...(competencia ? { competencia } : {}),
  });
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Pagamento registrado!" };
}

// ---------------------------------------------------------------- juros, acréscimos, descontos, pagos antes

const movimento = z.object({
  tipo: z.enum(["juros", "acrescimo", "desconto", "pagamento_anterior"], "Escolha o tipo."),
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data: z.iso.date("Informe a data."),
  observacao: z.string().max(200, "Observação muito longa (máx. 200).").nullable(),
});

export async function registrarMovimento(dividaId: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!z.uuid().safeParse(dividaId).success) return { erro: "Dívida inválida.", valores };
  const dados = movimento.safeParse({
    tipo: formData.get("tipo"),
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    data: texto(formData, "data"),
    observacao: opcional(formData, "observacao"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const supabase = await createClient();
  const { error } = await supabase.from("movimentos_divida").insert({ ...dados.data, casa_id: casa.id, divida_id: dividaId });
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Registrado! O saldo foi recalculado." };
}

export async function excluirMovimento(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Registro inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("movimentos_divida").delete().eq("casa_id", casa.id).eq("id", id);
  if (error) return { erro: mensagemErro(error, "") };
  atualizarTelas();
  return { ok: "Excluído." };
}
