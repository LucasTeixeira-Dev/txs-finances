"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contasLivres, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa, getUsuario } from "@/lib/dados";
import { lerValorBR, mesDeCampo } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

function atualizarTelas() {
  revalidatePath("/", "layout"); // Cartões, Planejamento, Início e Contas do mês usam as faturas
}

// ---------------------------------------------------------------- compras (RF12–RF14)

const compra = z.object({
  id: z.uuid().nullable(),
  cartao_id: z.uuid("Escolha o cartão."),
  data_compra: z.iso.date("Informe a data da compra."),
  descricao: z.string().min(1, "Informe a descrição.").max(120, "Descrição muito longa (máx. 120)."),
  categoria_id: z.uuid("Escolha a categoria."),
  valor_total: z.number("Valor inválido. Use o formato 1.234,56.").refine((v) => v !== 0, "O valor não pode ser zero."),
  num_parcelas: z.coerce.number("Informe as parcelas.").int().min(1, "Mínimo de 1 parcela.").max(60, "Máximo de 60 parcelas."),
  parcelas_pagas_antes: z.coerce.number("Informe quantas parcelas já foram pagas.").int().min(0, "Não pode ser negativo."),
  responsavel_id: z.uuid("Escolha quem usou o cartão."),
  primeira_competencia: z.iso.date().nullable(),
});

export async function salvarCompra(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const valor = lerValorBR(texto(formData, "valor_total"));
  const estorno = formData.get("estorno") === "on";
  const dados = compra.safeParse({
    id: opcional(formData, "id"),
    cartao_id: opcional(formData, "cartao_id"),
    data_compra: texto(formData, "data_compra"),
    descricao: texto(formData, "descricao"),
    categoria_id: opcional(formData, "categoria_id"),
    // Estorno/crédito é guardado como valor negativo (RF14)
    valor_total: valor === null ? Number.NaN : estorno ? -Math.abs(valor) : Math.abs(valor),
    num_parcelas: texto(formData, "num_parcelas") || "1",
    parcelas_pagas_antes: texto(formData, "parcelas_pagas_antes") || "0",
    responsavel_id: opcional(formData, "responsavel_id") ?? (await getUsuario()).id,
    // Vazio: o banco calcula pela data da compra e pelo fechamento (C02)
    primeira_competencia: mesDeCampo(texto(formData, "primeira_competencia")),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const { id, ...registro } = dados.data;
  if (registro.valor_total < 0 && registro.num_parcelas > 1) return { erro: "Estorno é lançado em 1 parcela.", valores };
  if (registro.parcelas_pagas_antes >= registro.num_parcelas) {
    return { erro: "As parcelas já pagas precisam ser menos que o total. Se todas já foram pagas, não precisa lançar.", valores };
  }

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("compras_cartao").update(registro).eq("casa_id", casa.id).eq("id", id)
    : await supabase.from("compras_cartao").insert({ ...registro, casa_id: casa.id });
  if (error) return { erro: mensagemErro(error, "Essa compra já existe."), valores };

  atualizarTelas();
  return { ok: id ? "Compra atualizada! As parcelas foram recalculadas." : "Compra lançada!" };
}

export async function excluirCompra(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Compra inválida." };
  const supabase = await createClient();
  // As parcelas saem junto (on delete cascade)
  const { error } = await supabase.from("compras_cartao").delete().eq("casa_id", casa.id).eq("id", id);
  if (error) return { erro: mensagemErro(error, "") };
  atualizarTelas();
  return { ok: "Compra excluída." };
}

// ---------------------------------------------------------------- faturas (RF15)

const pagamento = z.object({
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data: z.iso.date("Informe a data do pagamento."),
  conta_id: z.uuid("Escolha a conta de onde saiu."),
  descricao: z.string().min(1, "Informe a descrição.").max(120, "Descrição muito longa (máx. 120)."),
});

/** Pagar fatura: dinheiro saindo da conta. NÃO é despesa (a compra já foi consumo). */
export async function pagarFatura(faturaId: string, descricaoPadrao: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!z.uuid().safeParse(faturaId).success) return { erro: "Fatura inválida.", valores };
  const dados = pagamento.safeParse({
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    data: texto(formData, "data"),
    conta_id: opcional(formData, "conta_id"),
    descricao: texto(formData, "descricao") || descricaoPadrao,
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const d = dados.data;
  if ((await contasLivres(casa.id, [d.conta_id])).has(d.conta_id)) {
    return { erro: "A fatura é paga por uma conta do pote, não pela conta livre.", valores };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("lancamentos").insert({
    casa_id: casa.id,
    tipo: "pagamento_fatura",
    descricao: d.descricao,
    valor: d.valor,
    data: d.data,
    conta_origem_id: d.conta_id,
    fatura_id: faturaId,
  });
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Pagamento da fatura registrado!" };
}

/** Valor que o banco mostra na fatura (opcional). Quando preenchido, prevalece sobre o previsto (C07). */
export async function informarValorFatura(faturaId: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!z.uuid().safeParse(faturaId).success) return { erro: "Fatura inválida.", valores };
  const textoValor = texto(formData, "valor");
  const valor = textoValor === "" ? null : lerValorBR(textoValor);
  if (textoValor !== "" && (valor === null || valor < 0)) return { erro: "Valor inválido. Use o formato 1.234,56.", valores };

  const supabase = await createClient();
  const { error } = await supabase.from("faturas").update({ valor_informado: valor }).eq("casa_id", casa.id).eq("id", faturaId);
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: valor === null ? "Voltou a usar o previsto." : "Valor do banco salvo!" };
}
