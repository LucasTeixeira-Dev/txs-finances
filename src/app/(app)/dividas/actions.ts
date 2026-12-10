"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contasLivres, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { gravarComComprovante } from "@/lib/comprovantes";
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
  // Original obrigatório; com acordo, o saldo e as parcelas contam a partir dele
  valor_original: z.number("Valor original inválido. Use o formato 1.234,56.").positive("O valor original precisa ser maior que zero."),
  valor_acordo: z.number("Valor do acordo inválido. Use o formato 1.234,56.").positive("O valor do acordo precisa ser maior que zero.").nullable(),
  data_inicio: z.iso.date("Informe a data do acordo."),
  num_parcelas: z.number("Número de parcelas inválido.").int("Número de parcelas inválido.").min(1, "Mínimo 1 parcela.").max(600, "Máximo 600 parcelas.").nullable(),
  parcela_combinada: z.number("Parcela inválida. Use o formato 1.234,56.").positive("A parcela precisa ser maior que zero.").nullable(),
  parcelas_pagas_antes: z.number("Parcelas já pagas inválido.").int("Parcelas já pagas inválido.").min(0, "Parcelas já pagas não pode ser negativo."),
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
    valor_acordo: numeroOpcional(formData, "valor_acordo"),
    data_inicio: texto(formData, "data_inicio"),
    num_parcelas: numeroOpcional(formData, "num_parcelas"),
    parcela_combinada: numeroOpcional(formData, "parcela_combinada"),
    parcelas_pagas_antes: numeroOpcional(formData, "parcelas_pagas_antes") ?? 0,
    dia_vencimento: numeroOpcional(formData, "dia_vencimento"),
    prioridade: numeroOpcional(formData, "prioridade"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const { id, ...registro } = dados.data;
  // Sem número de parcelas = dívida sem parcelas (nem parcela, nem pagas antes)
  if (registro.num_parcelas === null) {
    if (registro.parcelas_pagas_antes > 0) return { erro: "Para informar parcelas já pagas, informe o número de parcelas.", valores };
    registro.parcela_combinada = null;
  } else {
    // Parcela em branco: o acordo (ou, sem acordo, o original) dividido pelas parcelas
    const devido = registro.valor_acordo ?? registro.valor_original;
    registro.parcela_combinada ??= Math.round((devido / registro.num_parcelas) * 100) / 100;
    if (registro.parcelas_pagas_antes > registro.num_parcelas) {
      return { erro: "As parcelas já pagas não podem passar do número de parcelas.", valores };
    }
  }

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
  const { error, erroArquivo } = await gravarComComprovante(supabase, casa.id, formData, (comprovante_path) =>
    supabase.from("lancamentos").insert({
      casa_id: casa.id, tipo: "pagamento_divida", descricao: d.descricao, valor: d.valor, data: d.data,
      conta_origem_id: d.conta_id, divida_id: dividaId, ...(competencia ? { competencia } : {}), comprovante_path,
    }));
  if (erroArquivo) return { erro: erroArquivo, valores };
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Pagamento registrado!" };
}

/** Lançamentos › Novo lançamento › Dívida: a dívida vem escolhida no formulário. */
export async function pagarDividaEscolhida(estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const dividaId = opcional(formData, "divida_id");
  if (!dividaId || !z.uuid().safeParse(dividaId).success) return { erro: "Escolha a dívida.", valores: valoresDe(formData) };
  return pagarDivida(dividaId, "Pagamento de dívida", estado, formData);
}

// ---------------------------------------------------------------- acréscimos e descontos antigos
// Não se registram mais (a mudança de valor é feita em Editar); os que já existem podem ser excluídos no Histórico.

export async function excluirMovimento(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Registro inválido." };
  const supabase = await createClient();
  const { error } = await supabase.from("movimentos_divida").delete().eq("casa_id", casa.id).eq("id", id);
  if (error) return { erro: mensagemErro(error, "") };
  atualizarTelas();
  return { ok: "Excluído." };
}
