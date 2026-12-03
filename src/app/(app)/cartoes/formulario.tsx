"use client";

import { useActionState, useId, useState, type FormEvent } from "react";
import { Retorno } from "@/components/formularios";
import { Botao, Caixa, Campo, Dica, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Opcao } from "@/lib/cadastros";
import type { Compra } from "@/lib/dados";
import { nomeMes, valorParaCampo } from "@/lib/format";
import { faturaDaParcela, primeiraFatura } from "@/lib/parcelas";
import { salvarCompra } from "./actions";

export type OpcaoCartao = Opcao & { fechamento: number; vencimento: number };
export type OpcoesCompra = { cartoes: OpcaoCartao[]; categorias: Opcao[]; membros: Opcao[] };

/** "A parcela 4/10 entra na fatura de Jan 2027": o mesmo cálculo do banco, para conferir antes de salvar. */
function previa(form: HTMLFormElement | FormData, cartoes: OpcaoCartao[]): string | null {
  const f = form instanceof FormData ? form : new FormData(form);
  const cartao = cartoes.find((k) => k.valor === f.get("cartao_id"));
  const data = String(f.get("data_compra") ?? "");
  const total = Number(f.get("num_parcelas") || 1);
  const pagas = Number(f.get("parcelas_pagas_antes") || 0);
  const manual = String(f.get("primeira_competencia") ?? "");
  if (!cartao || !/^\d{4}-\d{2}-\d{2}$/.test(data) || !(total >= 1) || !(pagas >= 0) || pagas >= total) return null;
  const primeira = /^\d{4}-\d{2}$/.test(manual) ? `${manual}-01` : primeiraFatura(data, cartao.fechamento, cartao.vencimento);
  const n = pagas + 1;
  const inicio = `${total > 1 ? `A parcela ${n}/${total}` : "A compra"} entra na fatura de ${nomeMes(faturaDaParcela(primeira, n))}`;
  return pagas > 0 ? `${inicio}. As parcelas 1 a ${pagas} ficam fora do app (já pagas).` : `${inicio}.`;
}

function Opcoes({ opcoes }: { opcoes: Opcao[] }) {
  return <>{opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</>;
}

/** Nova compra no cartão (RF12) ou edição. Editar valor, parcelas ou data recalcula as parcelas no banco. */
export function FormularioCompra({ compra: c, opcoes, usuarioId, hoje }: { compra?: Compra; opcoes: OpcoesCompra; usuarioId: string; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarCompra, undefined);
  const p = useId();
  const v = estado?.valores;
  const estornoAtual = c ? Number(c.valor_total) < 0 : false;
  const valorAtual = c ? valorParaCampo(Math.abs(Number(c.valor_total))) : "";
  const [aviso, setAviso] = useState<string | null>(null);
  const atualizar = (e: FormEvent<HTMLFormElement>) => setAviso(previa(e.currentTarget, opcoes.cartoes));

  return (
    <form action={acao} onChange={atualizar} className="flex flex-col gap-4">
      {c && <input type="hidden" name="id" value={c.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Selecao rotulo="Cartão" id={`${p}-cartao`} name="cartao_id" required defaultValue={v?.cartao_id ?? c?.cartao_id ?? ""}>
          <option value="" disabled>{opcoes.cartoes.length ? "Escolha" : "Cadastre um cartão em Configurações"}</option>
          <Opcoes opcoes={opcoes.cartoes} />
        </Selecao>
        <Campo rotulo="Data da compra" id={`${p}-data`} name="data_compra" type="date" required defaultValue={v?.data_compra ?? c?.data_compra ?? hoje} />
        <Campo rotulo="Descrição" id={`${p}-descricao`} name="descricao" required maxLength={120} placeholder="Ex.: Mercado"
          defaultValue={v?.descricao ?? c?.descricao ?? ""} />
        <Selecao rotulo="Categoria" id={`${p}-categoria`} name="categoria_id" required defaultValue={v?.categoria_id ?? c?.categoria_id ?? ""}>
          <option value="" disabled>Escolha</option>
          <Opcoes opcoes={opcoes.categorias} />
        </Selecao>
        <Campo rotulo="Valor total (R$)" id={`${p}-valor`} name="valor_total" required inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor_total ?? valorAtual} />
        <Campo rotulo="Parcelas (1 a 60)" id={`${p}-parcelas`} name="num_parcelas" type="number" min={1} max={60} required
          defaultValue={v?.num_parcelas ?? c?.num_parcelas ?? 1} />
        <Campo rotulo="Parcelas já pagas antes de cadastrar" id={`${p}-pagas`} name="parcelas_pagas_antes" type="number" min={0} max={59}
          defaultValue={v?.parcelas_pagas_antes ?? c?.parcelas_pagas_antes ?? 0} />
        <Selecao rotulo="Quem usou o cartão" id={`${p}-quem`} name="responsavel_id" required
          defaultValue={v?.responsavel_id ?? c?.responsavel_id ?? usuarioId}>
          <Opcoes opcoes={opcoes.membros} />
        </Selecao>
        <div className="flex items-end pb-2">
          <Caixa rotulo="É estorno ou crédito (abate a fatura)" id={`${p}-estorno`} name="estorno"
            defaultChecked={v ? v.estorno === "on" : estornoAtual} />
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-600 dark:text-zinc-400">O banco colocou em outra fatura?</summary>
        <div className="mt-3 flex flex-col gap-2">
          <Campo rotulo="Fatura da 1ª parcela (mês do vencimento)" id={`${p}-competencia`} name="primeira_competencia" type="month"
            defaultValue={v?.primeira_competencia ?? (c ? c.primeira_competencia.slice(0, 7) : "")} />
          <Dica>Deixe vazio para calcular pelo fechamento do cartão: compra no dia do fechamento já cai na fatura seguinte.</Dica>
        </div>
      </details>
      {aviso && <p className="text-sm text-zinc-700 dark:text-zinc-300" aria-live="polite">{aviso}</p>}
      <Dica>Cadastrando uma compra antiga? Informe quantas parcelas já pagou: o app cria só as que faltam, cada uma na fatura certa.</Dica>
      {c?.recorrencia_id && <Dica>Esta compra veio do &quot;Pagar&quot; de uma conta a pagar (Contas do mês).</Dica>}
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : c ? "Salvar alterações" : "Lançar compra"}
      </Botao>
    </form>
  );
}
