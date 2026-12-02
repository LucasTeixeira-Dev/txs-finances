"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CORES_CATEGORIA } from "@/components/ui";
import { gerenciarRegistro, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { getCasa } from "@/lib/dados";
import { createClient } from "@/lib/supabase/server";

const CAMINHO = "/configuracoes/categorias";
const CORES = CORES_CATEGORIA.map((c) => c.valor) as [string, ...string[]];

const comum = {
  nome: z.string().min(1, "Informe o nome da categoria.").max(60, "Nome muito longo (máx. 60)."),
  essencial: z.boolean(),
  cor: z.enum(CORES, "Cor inválida.").nullable(),
  pai_id: z.uuid("Categoria principal inválida.").nullable(),
};

// O tipo (receita/despesa) só é escolhido na criação. As regras de subcategoria ficam no banco
// (tg_categoria_hierarquia) e as mensagens chegam prontas.
const nova = z.object({ ...comum, tipo: z.enum(["receita", "despesa"], "Escolha receita ou despesa.") });
const edicao = z.object({ ...comum, id: z.uuid() });

export async function salvarCategoria(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const id = opcional(formData, "id");
  const base = {
    nome: texto(formData, "nome"),
    essencial: formData.get("essencial") === "on",
    cor: opcional(formData, "cor"),
    pai_id: opcional(formData, "pai_id"),
  };

  const supabase = await createClient();
  let error;
  if (id) {
    const dados = edicao.safeParse({ ...base, id });
    if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
    const { nome, essencial, cor, pai_id } = dados.data;
    ({ error } = await supabase.from("categorias").update({ nome, essencial, cor, pai_id }).eq("casa_id", casa.id).eq("id", id));
  } else {
    const dados = nova.safeParse({ ...base, tipo: formData.get("tipo") });
    if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
    // "Essencial" só faz sentido para despesa (C18: consumo essencial)
    const registro = { ...dados.data, essencial: dados.data.tipo === "despesa" && dados.data.essencial };
    ({ error } = await supabase.from("categorias").insert({ ...registro, casa_id: casa.id }));
  }
  if (error) return { erro: mensagemErro(error, "Já existe uma categoria com esse nome nesse tipo."), valores };

  revalidatePath(CAMINHO);
  return { ok: id ? "Categoria atualizada!" : "Categoria criada!" };
}

export async function gerenciarCategoria(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  return gerenciarRegistro(
    {
      tabela: "categorias",
      campoAtivo: "ativa",
      caminho: CAMINHO,
      emUso:
        "Esta categoria (ou uma subcategoria dela) já foi usada em lançamentos, compras, recorrências ou orçamento, " +
        "então não pode ser excluída. Nada foi apagado. Você pode desativá-la.",
    },
    id,
    formData,
  );
}
