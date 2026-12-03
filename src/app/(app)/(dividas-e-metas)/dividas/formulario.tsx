"use client";

import { useActionState, useId } from "react";
import { Retorno, type Acao } from "@/components/formularios";
import { Botao, Campo, Dica, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { TIPOS_CREDOR } from "@/lib/cadastros";
import type { Divida } from "@/lib/dados";
import { num, valorParaCampo } from "@/lib/format";
import { salvarDivida } from "./actions";

/** Nova dívida ou edição (RF19). Juros e parcela combinada são opcionais. */
export function FormularioDivida({ divida: d, hoje }: { divida?: Divida; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarDivida, undefined);
  const p = useId();
  const v = estado?.valores;
  const taxa = num(d?.taxa_juros_mensal);
  return (
    <form action={acao} className="flex flex-col gap-4">
      {d && <input type="hidden" name="id" value={d.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Credor (para quem deve)" id={`${p}-credor`} name="credor" required maxLength={80} placeholder="Ex.: Banco X, Fulano, IPVA atrasado"
          defaultValue={v?.credor ?? d?.credor ?? ""} />
        <Selecao rotulo="Tipo de credor" id={`${p}-tipo`} name="tipo_credor" defaultValue={v?.tipo_credor ?? d?.tipo_credor ?? "outro"}>
          {TIPOS_CREDOR.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
        </Selecao>
        <Campo rotulo="Valor original (R$)" id={`${p}-original`} name="valor_original" required inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor_original ?? valorParaCampo(d?.valor_original)} />
        <Campo rotulo="Data de início" id={`${p}-inicio`} name="data_inicio" type="date" required defaultValue={v?.data_inicio ?? d?.data_inicio ?? hoje} />
        <Campo rotulo="Juros (% ao mês, opcional)" id={`${p}-juros`} name="taxa_juros_mensal" inputMode="decimal" placeholder="Ex.: 2,5"
          defaultValue={v?.taxa_juros_mensal ?? (taxa === null ? "" : String(taxa).replace(".", ","))} />
        <Campo rotulo="Parcela combinada (R$, opcional)" id={`${p}-parcela`} name="parcela_combinada" inputMode="decimal" placeholder="0,00"
          defaultValue={v?.parcela_combinada ?? valorParaCampo(d?.parcela_combinada)} />
        <Campo rotulo="Dia de vencimento (opcional)" id={`${p}-dia`} name="dia_vencimento" type="number" min={1} max={31}
          defaultValue={v?.dia_vencimento ?? d?.dia_vencimento ?? ""} />
        <Campo rotulo="Prioridade (1 = primeiro a quitar)" id={`${p}-prioridade`} name="prioridade" type="number" min={1} max={99}
          defaultValue={v?.prioridade ?? d?.prioridade ?? ""} />
        <Campo rotulo="Descrição (opcional)" id={`${p}-descricao`} name="descricao" maxLength={200} defaultValue={v?.descricao ?? d?.descricao ?? ""} />
      </div>
      <Dica>O que já foi pago antes de usar a plataforma entra depois, em &quot;Juros, acréscimo ou desconto&quot; › Pago antes.</Dica>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : d ? "Salvar alterações" : "Cadastrar dívida"}</Botao>
    </form>
  );
}

/** Juros, acréscimo, desconto ou pagamento feito antes da plataforma. */
export function FormularioMovimento({ acao: acaoServidor, hoje }: { acao: Acao; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  const v = estado?.valores;
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Selecao rotulo="O que aconteceu" id={`${p}-tipo`} name="tipo" required defaultValue={v?.tipo ?? ""}>
          <option value="" disabled>Escolha</option>
          <option value="juros">Juros (aumenta o saldo)</option>
          <option value="acrescimo">Acréscimo / multa (aumenta o saldo)</option>
          <option value="desconto">Desconto (diminui o saldo)</option>
          <option value="pagamento_anterior">Pago antes da plataforma (diminui o saldo)</option>
        </Selecao>
        <Campo rotulo="Valor (R$)" id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder="0,00" defaultValue={v?.valor ?? ""} />
        <Campo rotulo="Data" id={`${p}-data`} name="data" type="date" required defaultValue={v?.data ?? hoje} />
        <Campo rotulo="Observação (opcional)" id={`${p}-obs`} name="observacao" maxLength={200} defaultValue={v?.observacao ?? ""} />
      </div>
      <Dica>Nada disso tira dinheiro da conta. Para pagar a dívida com dinheiro do pote, use &quot;Pagar&quot;.</Dica>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : "Registrar"}</Botao>
    </form>
  );
}
