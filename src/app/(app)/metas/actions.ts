"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contasLivres, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { lerValorBR } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

function atualizarTelas() {
  revalidatePath("/", "layout"); // Metas, Planejamento e Início (reserva de emergência)
}

// ---------------------------------------------------------------- cadastro (RF20)

const meta = z.object({
  id: z.uuid().nullable(),
  nome: z.string().min(1, "Informe o nome da meta.").max(60, "Nome muito longo (máx. 60)."),
  valor_alvo: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor-alvo precisa ser maior que zero.").nullable(),
  data_alvo: z.iso.date("Data inválida.").nullable(),
  conta_id: z.uuid("Conta inválida.").nullable(),
  saldo_inicial: z.number("Saldo inicial inválido. Use o formato 1.234,56.").min(0, "O saldo inicial não pode ser negativo."),
  reserva_emergencia: z.boolean(),
  prioridade: z.number().int().min(1, "Prioridade mínima é 1.").max(99, "Prioridade máxima é 99.").nullable(),
});

export async function salvarMeta(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const alvo = texto(formData, "valor_alvo");
  const saldo = texto(formData, "saldo_inicial");
  const prioridade = texto(formData, "prioridade");
  const dados = meta.safeParse({
    id: opcional(formData, "id"),
    nome: texto(formData, "nome"),
    valor_alvo: alvo === "" ? null : (lerValorBR(alvo) ?? Number.NaN),
    data_alvo: opcional(formData, "data_alvo"),
    conta_id: opcional(formData, "conta_id"),
    saldo_inicial: saldo === "" ? 0 : (lerValorBR(saldo) ?? Number.NaN),
    reserva_emergencia: formData.get("reserva_emergencia") === "on",
    prioridade: prioridade === "" ? null : Number(prioridade),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const { id, ...registro } = dados.data;

  const supabase = await createClient();
  const { error } = id
    ? await supabase.from("metas").update(registro).eq("casa_id", casa.id).eq("id", id)
    : await supabase.from("metas").insert({ ...registro, casa_id: casa.id });
  if (error?.code === "23505" && error.message.includes("ux_uma_reserva")) {
    return { erro: "Já existe uma reserva de emergência. Só uma meta pode ser a reserva.", valores };
  }
  if (error) return { erro: mensagemErro(error, "Já existe uma meta com esse nome."), valores };
  atualizarTelas();
  return { ok: id ? "Meta atualizada!" : "Meta criada!" };
}

export async function excluirMeta(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Meta inválida." };
  const supabase = await createClient();
  const { error } = await supabase.from("metas").delete().eq("casa_id", casa.id).eq("id", id);
  if (error?.code === "23503") return { erro: "Esta meta já tem aportes ou está no orçamento, então não pode ser excluída." };
  if (error) return { erro: mensagemErro(error, "") };
  atualizarTelas();
  return { ok: "Meta excluída." };
}

// ---------------------------------------------------------------- guardar (aporte) e resgatar

const movimento = z.object({
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data: z.iso.date("Informe a data."),
  conta_id: z.uuid("Escolha a conta."),
  descricao: z.string().min(1, "Informe a descrição.").max(120, "Descrição muito longa (máx. 120)."),
});

export async function movimentarMeta(
  metaId: string, tipo: "aporte_meta" | "resgate_meta", descricaoPadrao: string, _estado: EstadoForm, formData: FormData,
): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!z.uuid().safeParse(metaId).success || (tipo !== "aporte_meta" && tipo !== "resgate_meta")) return { erro: "Meta inválida.", valores };
  const dados = movimento.safeParse({
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    data: texto(formData, "data"),
    conta_id: opcional(formData, "conta_id"),
    descricao: texto(formData, "descricao") || descricaoPadrao,
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const d = dados.data;
  if ((await contasLivres(casa.id, [d.conta_id])).has(d.conta_id)) return { erro: "Use uma conta do pote, não a conta livre.", valores };

  const supabase = await createClient();
  const { data: m } = await supabase.from("metas").select("conta_id").eq("casa_id", casa.id).eq("id", metaId).maybeSingle();
  if (!m) return { erro: "Meta não encontrada.", valores };
  // O dinheiro da meta continua nas contas de vocês (C10/C19): guardar leva para a conta da meta e resgatar traz de
  // volta. Meta sem conta, ou na mesma conta escolhida: origem = destino, o saldo não muda e o valor só fica marcado.
  const contaDaMeta = (m.conta_id as string | null) ?? d.conta_id;
  const { error } = await supabase.from("lancamentos").insert({
    casa_id: casa.id, tipo, descricao: d.descricao, valor: d.valor, data: d.data, meta_id: metaId,
    conta_origem_id: tipo === "aporte_meta" ? d.conta_id : contaDaMeta,
    conta_destino_id: tipo === "aporte_meta" ? contaDaMeta : d.conta_id,
  });
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: tipo === "aporte_meta" ? "Guardado!" : "Resgate registrado!" };
}
