"use client";

import { useActionState, useId, useState } from "react";
import { Retorno } from "@/components/formularios";
import { Botao, Campo, Dica, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { TIPOS_CREDOR } from "@/lib/cadastros";
import type { Divida } from "@/lib/dados";
import { lerValorBR, valorParaCampo } from "@/lib/format";
import { salvarDivida } from "./actions";

/** (Acordo ou, sem acordo, original) ÷ parcelas, arredondado no centavo ("" se faltar algo). */
function parcelaDoDevido(original: string, acordo: string, parcelas: string): string {
  const total = acordo.trim() !== "" ? lerValorBR(acordo) : lerValorBR(original);
  const n = Number(parcelas);
  if (total === null || total <= 0 || !Number.isInteger(n) || n < 1) return "";
  return valorParaCampo(Math.round((total / n) * 100) / 100);
}

/**
 * Nova dívida ou edição (RF19). Valor original (obrigatório), valor do acordo (opcional: com ele, o saldo
 * conta a partir do acordo), em quantas parcelas (vazio = sem parcelas), a parcela (calculada, dá para
 * trocar) e quantas já foram pagas antes da plataforma.
 */
export function FormularioDivida({ divida: d, hoje }: { divida?: Divida; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarDivida, undefined);
  const p = useId();
  const v = estado?.valores;
  const [original, setOriginal] = useState(v?.valor_original ?? valorParaCampo(d?.valor_original));
  const [acordo, setAcordo] = useState(v?.valor_acordo ?? valorParaCampo(d?.valor_acordo));
  const [parcelas, setParcelas] = useState(v?.num_parcelas ?? (d?.num_parcelas ? String(d.num_parcelas) : ""));
  const [parcela, setParcela] = useState(v?.parcela_combinada ?? valorParaCampo(d?.parcela_combinada));
  // Enquanto a pessoa não mexer na parcela, ela acompanha o devido ÷ parcelas
  const [parcelaManual, setParcelaManual] = useState(
    !!v?.parcela_combinada || (!!d?.parcela_combinada && parcelaDoDevido(original, acordo, parcelas) !== parcela),
  );
  const comParcelas = parcelas.trim() !== "";

  function mudar(novoOriginal: string, novoAcordo: string, novasParcelas: string) {
    setOriginal(novoOriginal);
    setAcordo(novoAcordo);
    setParcelas(novasParcelas);
    if (!parcelaManual) setParcela(parcelaDoDevido(novoOriginal, novoAcordo, novasParcelas));
  }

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
          value={original} onChange={(e) => mudar(e.target.value, acordo, parcelas)} />
        <Campo rotulo="Valor do acordo (R$, opcional)" id={`${p}-acordo`} name="valor_acordo" inputMode="decimal" placeholder="Quanto ficou depois de negociar"
          value={acordo} onChange={(e) => mudar(original, e.target.value, parcelas)} />
        <Campo rotulo="Número de parcelas (vazio = sem parcelas)" id={`${p}-parcelas`} name="num_parcelas" type="number" min={1} max={600}
          value={parcelas} onChange={(e) => mudar(original, acordo, e.target.value)} />
        {comParcelas && (
          <Campo rotulo="Valor da parcela (R$)" id={`${p}-parcela`} name="parcela_combinada" inputMode="decimal" placeholder="Valor ÷ parcelas"
            value={parcela} onChange={(e) => { setParcela(e.target.value); setParcelaManual(e.target.value.trim() !== ""); }} />
        )}
        {comParcelas && (
          <Campo rotulo="Parcelas já pagas antes da plataforma" id={`${p}-pagas`} name="parcelas_pagas_antes" type="number" min={0} max={Number(parcelas) || undefined}
            defaultValue={v?.parcelas_pagas_antes ?? (d?.parcelas_pagas_antes ? String(d.parcelas_pagas_antes) : "0")} />
        )}
        <Campo rotulo="Dia de vencimento (opcional)" id={`${p}-dia`} name="dia_vencimento" type="number" min={1} max={31}
          defaultValue={v?.dia_vencimento ?? d?.dia_vencimento ?? ""} />
        <Campo rotulo="Data do acordo" id={`${p}-inicio`} name="data_inicio" type="date" required defaultValue={v?.data_inicio ?? d?.data_inicio ?? hoje} />
        <Campo rotulo="Prioridade (1 = primeiro a quitar)" id={`${p}-prioridade`} name="prioridade" type="number" min={1} max={99}
          defaultValue={v?.prioridade ?? d?.prioridade ?? ""} />
        <Campo rotulo="Descrição (opcional)" id={`${p}-descricao`} name="descricao" maxLength={200} defaultValue={v?.descricao ?? d?.descricao ?? ""} />
      </div>
      <Dica>
        Com valor do acordo, o saldo conta a partir dele e a tela mostra quanto vocês economizaram; sem acordo, conta o valor original.
        {" "}{comParcelas
          ? "A parcela vem do acordo (ou do original) ÷ parcelas; se a do boleto for outra, troque. As parcelas pagas antes abatem o saldo sem tirar dinheiro das contas."
          : "Sem parcelas: cada pagamento abate o saldo, no valor que você informar."}
      </Dica>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : d ? "Salvar alterações" : "Cadastrar dívida"}</Botao>
    </form>
  );
}
