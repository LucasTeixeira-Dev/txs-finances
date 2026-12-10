"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contasLivres, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { apagarComprovantes, arquivoDoFormulario, gravarComComprovante } from "@/lib/comprovantes";
import { getCasa } from "@/lib/dados";
import { lerValorBR, mesDaData } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const esquema = z.object({
  id: z.uuid().nullable(),
  tipo: z.enum(["receita", "despesa", "transferencia"], "Escolha o tipo do lançamento."),
  descricao: z.string().min(1, "Informe a descrição.").max(120, "Descrição muito longa (máx. 120)."),
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data: z.iso.date("Informe a data."),
  conta_origem_id: z.uuid("Conta de origem inválida.").nullable(),
  conta_destino_id: z.uuid("Conta de destino inválida.").nullable(),
  categoria_id: z.uuid("Categoria inválida.").nullable(),
  natureza_receita: z.enum(["variavel", "avulsa"], "Escolha se a receita é variável ou avulsa.").nullable(),
  observacao: z.string().max(500, "Observação muito longa (máx. 500).").nullable(),
});

/** Campos obrigatórios por tipo (o banco confere de novo em ck_lancamento_por_tipo). */
function faltando(d: z.infer<typeof esquema>, editandoFixa: boolean): string | null {
  if (d.tipo === "despesa") {
    if (!d.conta_origem_id) return "Escolha a conta de onde o dinheiro saiu.";
    if (!d.categoria_id) return "Escolha a categoria.";
  }
  if (d.tipo === "receita") {
    if (!d.conta_destino_id) return "Escolha a conta onde o dinheiro entrou.";
    if (!d.categoria_id) return "Escolha a categoria.";
    if (!d.natureza_receita && !editandoFixa) return "Escolha se a receita é variável ou avulsa.";
  }
  if (d.tipo === "transferencia") {
    if (!d.conta_origem_id || !d.conta_destino_id) return "Escolha as duas contas da transferência.";
    if (d.conta_origem_id === d.conta_destino_id) return "Origem e destino precisam ser contas diferentes.";
  }
  return null;
}

export async function salvarLancamento(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const dados = esquema.safeParse({
    id: opcional(formData, "id"),
    tipo: formData.get("tipo"),
    descricao: texto(formData, "descricao"),
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    data: texto(formData, "data"),
    conta_origem_id: opcional(formData, "conta_origem_id"),
    conta_destino_id: opcional(formData, "conta_destino_id"),
    categoria_id: opcional(formData, "categoria_id"),
    // Sem escolha, a receita entra como "outra entrada" (avulsa)
    natureza_receita: opcional(formData, "natureza_receita") ?? (formData.get("tipo") === "receita" ? "avulsa" : null),
    observacao: opcional(formData, "observacao"),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const d = dados.data;
  const supabase = await createClient();

  // Na edição, o tipo e o vínculo com a conta a pagar/receber não mudam
  const atual = d.id
    ? (await supabase.from("lancamentos").select("tipo, recorrencia_id").eq("casa_id", casa.id).eq("id", d.id).maybeSingle()).data
    : null;
  if (d.id && (!atual || atual.tipo !== d.tipo)) return { erro: "Lançamento não encontrado.", valores };
  const deRecorrencia = Boolean(atual?.recorrencia_id);

  const problema = faltando(d, deRecorrencia);
  if (problema) return { erro: problema, valores };

  // Conta livre: os gastos dentro dela não são lançados. Ela só recebe transferências.
  const livres = await contasLivres(casa.id, [d.conta_origem_id, d.conta_destino_id]);
  if (d.conta_origem_id && livres.has(d.conta_origem_id)) {
    return { erro: "Conta livre não é origem de lançamentos: os gastos dentro dela não são lançados.", valores };
  }
  if (d.tipo === "receita" && d.conta_destino_id && livres.has(d.conta_destino_id)) {
    return { erro: "Receita entra numa conta do pote. Para a conta livre, use uma transferência.", valores };
  }

  const campos = {
    descricao: d.descricao,
    valor: d.valor,
    data: d.data,
    conta_origem_id: d.tipo === "receita" ? null : d.conta_origem_id,
    conta_destino_id: d.tipo === "despesa" ? null : d.conta_destino_id,
    categoria_id: d.tipo === "transferencia" ? null : d.categoria_id,
    observacao: d.observacao,
  };

  // Na edição, o comprovante é trocado por "Comprovante" na lista (não por aqui)
  const { error, erroArquivo }: { error: { code?: string; message?: string } | null; erroArquivo?: string } = d.id
    ? await supabase
        .from("lancamentos")
        .update({
          ...campos,
          // Pagamento de conta fixa continua no mês que pagou; os demais seguem o mês da data
          ...(deRecorrencia ? {} : { competencia: mesDaData(d.data) }),
          ...(d.tipo === "receita" && !deRecorrencia ? { natureza_receita: d.natureza_receita } : {}),
        })
        .eq("casa_id", casa.id)
        .eq("id", d.id)
    : await gravarComComprovante(supabase, casa.id, formData, (comprovante_path) =>
        supabase.from("lancamentos").insert({
          ...campos,
          casa_id: casa.id,
          tipo: d.tipo,
          natureza_receita: d.tipo === "receita" ? d.natureza_receita : null,
          comprovante_path,
        }));
  if (erroArquivo) return { erro: erroArquivo, valores };
  if (error) return { erro: mensagemErro(error, "Esse lançamento já existe."), valores };

  revalidatePath("/", "layout");
  return { ok: d.id ? "Lançamento atualizado!" : "Lançamento registrado!" };
}

export async function excluirLancamento(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Lançamento inválido." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("lancamentos").delete().eq("casa_id", casa.id).eq("id", id).select("comprovante_path");
  if (error) return { erro: mensagemErro(error, "") };
  await apagarComprovantes(supabase, (data ?? []).map((l) => l.comprovante_path)); // o comprovante sai junto
  revalidatePath("/", "layout");
  return { ok: "Lançamento excluído." };
}

// ---------------------------------------------------------------- comprovante (anexar, trocar, remover)

/** Anexa ou troca o comprovante de um lançamento já registrado (ex.: confirmado com 1 clique). */
export async function salvarComprovante(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Lançamento inválido." };
  if (!arquivoDoFormulario(formData)) return { erro: "Escolha a foto ou o PDF do comprovante." };
  const supabase = await createClient();
  const { data: atual } = await supabase.from("lancamentos").select("comprovante_path").eq("casa_id", casa.id).eq("id", id).maybeSingle();
  if (!atual) return { erro: "Lançamento não encontrado." };

  const { error, erroArquivo } = await gravarComComprovante(supabase, casa.id, formData, (comprovante_path) =>
    supabase.from("lancamentos").update({ comprovante_path }).eq("casa_id", casa.id).eq("id", id));
  if (erroArquivo) return { erro: erroArquivo };
  if (error) return { erro: mensagemErro(error, "") };
  await apagarComprovantes(supabase, [atual.comprovante_path]); // o anterior, se havia
  revalidatePath("/", "layout");
  return { ok: atual.comprovante_path ? "Comprovante trocado!" : "Comprovante anexado!" };
}

export async function removerComprovante(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  if (!z.uuid().safeParse(id).success) return { erro: "Lançamento inválido." };
  const supabase = await createClient();
  const { data: atual } = await supabase.from("lancamentos").select("comprovante_path").eq("casa_id", casa.id).eq("id", id).maybeSingle();
  if (!atual?.comprovante_path) return { erro: "Esse lançamento não tem comprovante." };
  const { error } = await supabase.from("lancamentos").update({ comprovante_path: null }).eq("casa_id", casa.id).eq("id", id);
  if (error) return { erro: mensagemErro(error, "") };
  await apagarComprovantes(supabase, [atual.comprovante_path]);
  revalidatePath("/", "layout");
  return { ok: "Comprovante removido." };
}
