"use server";

/**
 * Server Actions das contas a pagar e a receber (tabela recorrencias, aba Contas do mês):
 * fixa (mesmo valor todo mês), variável (repete, valor muda; a pagar tem valor planejado e o real
 * é digitado ao pagar) e avulsa (uma vez só, com valor e data).
 * Recorrência não gera registros: aparece por cálculo (C14). Pagar/receber cria o lançamento
 * (ou a compra 1× no cartão) vinculado a ela naquele mês.
 */

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { contasLivres, mensagemErro, opcional, texto, valoresDe, type EstadoForm } from "@/lib/acoes";
import { gravarComComprovante } from "@/lib/comprovantes";
import { getCasa, getUsuario, type Recorrencia } from "@/lib/dados";
import { lerValorBR, mesDeCampo, mesDeData } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const uuid = z.uuid();

async function buscarRecorrencia(casaId: string, id: string): Promise<Recorrencia | null> {
  if (!uuid.safeParse(id).success) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("recorrencias")
    .select("id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento, forma, conta_id, cartao_id, responsavel_id, inicio_mes, fim_mes")
    .eq("casa_id", casaId)
    .eq("id", id)
    .maybeSingle();
  return (data as Recorrencia | null) ?? null;
}

function atualizarTelas() {
  revalidatePath("/", "layout"); // Contas do mês, Lançamentos e Início usam os mesmos dados
}

// ---------------------------------------------------------------- cadastrar e editar

const cadastro = z.object({
  descricao: z.string().min(1, "Informe a descrição.").max(80, "Descrição muito longa (máx. 80)."),
  categoria_id: z.uuid("Escolha a categoria."),
  dia_vencimento: z.coerce.number("Escolha o dia.").int().min(1, "Dia inválido.").max(31, "Dia inválido."),
  conta_id: z.uuid("Conta inválida.").nullable(),
  cartao_id: z.uuid("Cartão inválido.").nullable(),
  responsavel_id: z.uuid("Pessoa inválida.").nullable(),
  inicio_mes: z.iso.date("Informe o mês de início."),
});

const nova = cadastro.extend({
  tipo: z.enum(["receita", "despesa"]),
  natureza: z.enum(["fixa", "variavel", "avulsa"], "Escolha o tipo: fixa, variável ou avulsa."),
  forma: z.enum(["conta", "cartao"], "Escolha conta ou cartão."),
  valor_previsto: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero.").nullable(),
});

export async function salvarRecorrencia(_estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const id = opcional(formData, "id");
  const base = {
    descricao: texto(formData, "descricao"),
    categoria_id: opcional(formData, "categoria_id"),
    dia_vencimento: texto(formData, "dia_vencimento"),
    conta_id: opcional(formData, "conta_id"),
    cartao_id: opcional(formData, "cartao_id"),
    responsavel_id: opcional(formData, "responsavel_id"),
    inicio_mes: mesDeCampo(texto(formData, "inicio_mes")) ?? "",
  };
  const supabase = await createClient();
  // Avulsa: uma data só (vencimento). Dela saem o mês (início = fim) e o dia.
  const vencimento = texto(formData, "vencimento");
  const naturezaInformada = formData.get("natureza");
  const avulsaNova = !id && naturezaInformada === "avulsa";
  if (avulsaNova || (id && vencimento)) {
    const mes = mesDeData(vencimento);
    if (!mes) return { erro: "Informe a data.", valores };
    base.inicio_mes = mes;
    base.dia_vencimento = String(Number(vencimento.slice(8, 10)));
  }

  // Edição: tipo, natureza e forma não mudam aqui. Fixa muda de valor por "Novo valor a partir de";
  // avulsa muda o valor e a data aqui mesmo (ela só existe num mês).
  if (id) {
    const atual = await buscarRecorrencia(casa.id, id);
    if (!atual) return { erro: "Conta não encontrada.", valores };
    const avulsa = atual.natureza === "avulsa";
    // A avulsa existe num mês só: depois de paga, editar seria mexer no próprio pagamento
    if (avulsa && (await jaFoiFeita(casa.id, id))) {
      return { erro: `Ela já foi ${atual.tipo === "receita" ? "recebida" : "paga"}. Para corrigir, exclua o lançamento (ou a compra no cartão) e ${atual.tipo === "receita" ? "receba" : "pague"} de novo.`, valores };
    }
    if (avulsa && !vencimento) return { erro: "Informe a data.", valores };
    const valorAvulsa = avulsa ? lerValorBR(texto(formData, "valor_previsto")) : null;
    if (avulsa && (valorAvulsa === null || valorAvulsa <= 0)) return { erro: "Informe um valor maior que zero.", valores };
    // Conta variável antiga, sem planejado: pode receber o valor planejado aqui (opcional).
    // Depois de ter um, ele muda só por "Novo valor a partir de".
    const planejadoTexto = texto(formData, "valor_previsto");
    const recebePlanejado = atual.natureza === "variavel" && atual.tipo === "despesa" && atual.valor_previsto === null && planejadoTexto !== "";
    const planejado = recebePlanejado ? lerValorBR(planejadoTexto) : null;
    if (recebePlanejado && (planejado === null || planejado <= 0)) return { erro: "Valor planejado inválido. Use o formato 1.234,56.", valores };
    const dados = cadastro.safeParse(base);
    if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
    const d = dados.data;
    const erroForma = conferirForma(atual.tipo, atual.forma, d.conta_id, d.cartao_id);
    if (erroForma) return { erro: erroForma, valores };
    if (await usaContaLivre(casa.id, d.conta_id)) return { erro: "Use uma conta do pote, não a conta livre.", valores };
    const { error } = await supabase
      .from("recorrencias")
      .update({
        descricao: d.descricao, categoria_id: d.categoria_id, dia_vencimento: d.dia_vencimento, inicio_mes: d.inicio_mes,
        ...(avulsa ? { fim_mes: d.inicio_mes, valor_previsto: valorAvulsa } : {}),
        ...(recebePlanejado ? { valor_previsto: planejado } : {}),
        conta_id: atual.forma === "conta" ? d.conta_id : null,
        cartao_id: atual.forma === "cartao" ? d.cartao_id : null,
        responsavel_id: atual.forma === "cartao" ? d.responsavel_id : null,
      })
      .eq("casa_id", casa.id)
      .eq("id", id);
    if (error) return { erro: mensagemErro(error, "Já existe uma conta assim."), valores };
    atualizarTelas();
    return { ok: "Alterações salvas!" };
  }

  const valorTexto = texto(formData, "valor_previsto");
  const dados = nova.safeParse({
    ...base,
    tipo: formData.get("tipo"),
    natureza: formData.get("natureza"),
    forma: formData.get("forma") ?? "conta",
    valor_previsto: valorTexto === "" ? null : (lerValorBR(valorTexto) ?? Number.NaN),
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const d = dados.data;
  // Fixa, avulsa e conta variável a pagar (valor planejado) têm valor; a renda variável é digitada ao receber
  const comValor = d.natureza !== "variavel" || d.tipo === "despesa";
  if (comValor && d.valor_previsto === null) {
    return { erro: d.natureza === "variavel" ? "Informe o valor planejado (quanto essa conta costuma vir)." : "Informe o valor.", valores };
  }
  if (d.tipo === "receita" && !d.conta_id) return { erro: "Escolha a conta onde o dinheiro entra.", valores };
  const erroForma = conferirForma(d.tipo, d.forma, d.conta_id, d.cartao_id);
  if (erroForma) return { erro: erroForma, valores };
  if (await usaContaLivre(casa.id, d.conta_id)) return { erro: "Use uma conta do pote, não a conta livre.", valores };

  const { error } = await supabase.from("recorrencias").insert({
    casa_id: casa.id,
    descricao: d.descricao,
    tipo: d.tipo,
    natureza: d.natureza,
    categoria_id: d.categoria_id,
    valor_previsto: comValor ? d.valor_previsto : null,
    dia_vencimento: d.dia_vencimento,
    forma: d.forma,
    conta_id: d.forma === "conta" ? d.conta_id : null,
    cartao_id: d.forma === "cartao" ? d.cartao_id : null,
    responsavel_id: d.forma === "cartao" ? d.responsavel_id : null,
    inicio_mes: d.inicio_mes,
    fim_mes: d.natureza === "avulsa" ? d.inicio_mes : null,
  });
  if (error) return { erro: mensagemErro(error, "Já existe uma conta assim."), valores };
  atualizarTelas();
  return { ok: d.tipo === "receita" ? "Conta a receber cadastrada!" : "Conta a pagar cadastrada!" };
}

function conferirForma(tipo: string, forma: string, contaId: string | null, cartaoId: string | null): string | null {
  if (forma === "cartao" && tipo !== "despesa") return "Só despesas podem ser pagas no cartão.";
  if (forma === "cartao" && !cartaoId) return "Escolha o cartão.";
  if (forma === "conta" && cartaoId && !contaId) return "Escolha a conta.";
  return null;
}

/** Já tem pagamento/recebimento (lançamento não cancelado ou compra no cartão) vinculado à recorrência. */
async function jaFoiFeita(casaId: string, id: string): Promise<boolean> {
  const supabase = await createClient();
  const [lancamentos, compras] = await Promise.all([
    supabase.from("lancamentos").select("id", { count: "exact", head: true })
      .eq("casa_id", casaId).eq("recorrencia_id", id).neq("status", "cancelado"),
    supabase.from("compras_cartao").select("id", { count: "exact", head: true })
      .eq("casa_id", casaId).eq("recorrencia_id", id),
  ]);
  return (lancamentos.count ?? 0) + (compras.count ?? 0) > 0;
}

async function usaContaLivre(casaId: string, contaId: string | null): Promise<boolean> {
  return contaId ? (await contasLivres(casaId, [contaId])).has(contaId) : false;
}

// ---------------------------------------------------------------- pagar / receber no mês

const pagamento = z.object({
  valor: z.number("Valor inválido. Use o formato 1.234,56.").positive("O valor precisa ser maior que zero."),
  data: z.iso.date("Informe a data."),
  conta_id: z.uuid("Escolha a conta.").nullable(),
  descricao: z.string().min(1, "Informe a descrição.").max(120, "Descrição muito longa (máx. 120)."),
});

export async function pagarRecorrencia(id: string, competencia: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const r = await buscarRecorrencia(casa.id, id);
  if (!r) return { erro: "Conta não encontrada.", valores };
  if (!z.iso.date().safeParse(competencia).success) return { erro: "Mês inválido.", valores };

  const dados = pagamento.safeParse({
    valor: lerValorBR(texto(formData, "valor")) ?? Number.NaN,
    data: texto(formData, "data"),
    conta_id: opcional(formData, "conta_id"),
    descricao: texto(formData, "descricao") || r.descricao,
  });
  if (!dados.success) return { erro: dados.error.issues[0]?.message, valores };
  const d = dados.data;
  const supabase = await createClient();
  const jaFeito = r.tipo === "receita" ? "Essa renda já foi recebida neste mês." : "Essa conta já foi paga neste mês.";

  if (r.forma === "cartao") {
    // No cartão, pagar = lançar uma compra 1× (o banco gera a parcela e a fatura)
    const usuario = await getUsuario();
    const { error } = await supabase.from("compras_cartao").insert({
      casa_id: casa.id,
      cartao_id: r.cartao_id,
      data_compra: d.data,
      descricao: d.descricao,
      categoria_id: r.categoria_id,
      valor_total: d.valor,
      num_parcelas: 1,
      responsavel_id: r.responsavel_id ?? usuario.id,
      recorrencia_id: r.id,
      recorrencia_mes: competencia,
    });
    if (error) return { erro: mensagemErro(error, jaFeito), valores };
  } else {
    if (!d.conta_id) return { erro: r.tipo === "receita" ? "Escolha a conta onde entrou." : "Escolha a conta de onde saiu.", valores };
    if (await usaContaLivre(casa.id, d.conta_id)) return { erro: "Use uma conta do pote, não a conta livre.", valores };
    const { error, erroArquivo } = await gravarComComprovante(supabase, casa.id, formData, (comprovante_path) =>
      supabase.from("lancamentos").insert({
        casa_id: casa.id,
        tipo: r.tipo,
        descricao: d.descricao,
        valor: d.valor,
        data: d.data,
        competencia, // conta do mês, mesmo se paga em outro dia
        conta_origem_id: r.tipo === "despesa" ? d.conta_id : null,
        conta_destino_id: r.tipo === "receita" ? d.conta_id : null,
        categoria_id: r.categoria_id,
        recorrencia_id: r.id,
        natureza_receita: r.tipo === "receita" ? r.natureza : null, // o banco confere pelo cadastro
        comprovante_path,
      }));
    if (erroArquivo) return { erro: erroArquivo, valores };
    if (error) return { erro: mensagemErro(error, jaFeito), valores };
  }

  atualizarTelas();
  return { ok: r.tipo === "receita" ? "Recebimento registrado!" : "Pagamento registrado!" };
}

// ---------------------------------------------------------------- novo valor a partir de um mês

export async function reajustarRecorrencia(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  if (!uuid.safeParse(id).success) return { erro: "Conta inválida.", valores };
  const valor = lerValorBR(texto(formData, "valor"));
  const mes = mesDeCampo(texto(formData, "mes"));
  if (valor === null || valor <= 0) return { erro: "Informe um valor maior que zero.", valores };
  if (!mes) return { erro: "Informe a partir de qual mês.", valores };

  const supabase = await createClient();
  // fn_reajustar_recorrencia encerra a versão antiga e cria a nova numa transação só
  const { error } = await supabase.rpc("fn_reajustar_recorrencia", { p_recorrencia: id, p_mes: mes, p_valor: valor });
  if (error) return { erro: mensagemErro(error, ""), valores };
  atualizarTelas();
  return { ok: "Novo valor salvo!" };
}

// ---------------------------------------------------------------- remover (grava o último mês)

export async function removerRecorrencia(id: string, _estado: EstadoForm, formData: FormData): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const valores = valoresDe(formData);
  const r = await buscarRecorrencia(casa.id, id);
  if (!r) return { erro: "Conta não encontrada.", valores };
  const ultimo = mesDeCampo(texto(formData, "ultimo_mes"));
  if (!ultimo) return { erro: "Informe o último mês em que ela aparece.", valores };

  const supabase = await createClient();
  if (ultimo < r.inicio_mes) {
    // Antes do início: nunca apareceu, então pode sair de vez (se nunca foi paga)
    const { error } = await supabase.from("recorrencias").delete().eq("casa_id", casa.id).eq("id", id);
    if (error?.code === "23503") return { erro: "Esta conta já tem pagamentos. Escolha um último mês que inclua os meses pagos.", valores };
    if (error) return { erro: mensagemErro(error, ""), valores };
  } else {
    // tg_recorrencia_periodo barra se já houver pagamento depois do último mês
    const { error } = await supabase.from("recorrencias").update({ fim_mes: ultimo }).eq("casa_id", casa.id).eq("id", id);
    if (error) return { erro: mensagemErro(error, ""), valores };
  }
  atualizarTelas();
  return { ok: "Removida." };
}

// ---------------------------------------------------------------- excluir (avulsa: existe num mês só)

export async function excluirRecorrencia(id: string): Promise<EstadoForm> {
  const casa = await getCasa(); // revalida a sessão aqui dentro
  const r = await buscarRecorrencia(casa.id, id);
  if (!r) return { erro: "Conta não encontrada." };
  const supabase = await createClient();
  const { error } = await supabase.from("recorrencias").delete().eq("casa_id", casa.id).eq("id", id);
  if (error?.code === "23503") {
    return { erro: `Ela já foi ${r.tipo === "receita" ? "recebida" : "paga"}. Para desfazer, exclua o lançamento em Lançamentos antes de excluir a conta.` };
  }
  if (error) return { erro: mensagemErro(error, "") };
  atualizarTelas();
  return { ok: "Excluída." };
}
