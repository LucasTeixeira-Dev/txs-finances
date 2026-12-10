"use client";

import { useActionState, useId, useState, type ReactNode } from "react";
import { CampoComprovante } from "@/components/comprovante";
import { Botao, Campo, Dica, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Opcao } from "@/lib/cadastros";
import type { Lancamento } from "@/lib/dados";
import { brl, valorParaCampo } from "@/lib/format";
import { pagarDividaEscolhida } from "../dividas/actions";
import { salvarLancamento } from "./actions";

type TipoRapido = "despesa" | "receita" | "transferencia" | "pagamento_divida";

/** Dívida em aberto, para o "Novo lançamento › Dívida": parcelada sugere a próxima parcela; sem parcelas, pede o valor. */
export type OpcaoDivida = {
  valor: string; rotulo: string; saldo: number;
  /** parcelada: próxima parcela (a última fecha o saldo) e "5 de 10" */
  proxima: number | null; parcela: string | null;
};

export type OpcoesLancamento = {
  contasPote: Opcao[];
  contasComLivre: Opcao[];
  categoriasDespesa: Opcao[];
  categoriasReceita: Opcao[];
  /** só a tela Lançamentos oferece pagar dívida */
  dividas?: OpcaoDivida[];
};

type Props = {
  lancamento?: Lancamento;
  /** tipos oferecidos na criação (Contas do mês › A receber só oferece receita) */
  tipos?: TipoRapido[];
  opcoes: OpcoesLancamento;
  hoje: string;
};

const ROTULOS: Record<TipoRapido, string> = {
  despesa: "Despesa (saiu)", receita: "Receita (entrou)", transferencia: "Transferência", pagamento_divida: "Dívida",
};

function Opcoes({ opcoes }: { opcoes: Opcao[] }) {
  return <>{opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}</>;
}

/** Lançamento rápido (criar) ou edição de um lançamento. Os campos mudam conforme o tipo. */
export function FormularioLancamento({ lancamento: l, tipos = ["despesa", "receita", "transferencia"], opcoes, hoje }: Props) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarLancamento, undefined);
  const p = useId();
  const v = estado?.valores;
  const [tipo, setTipo] = useState<string>(l?.tipo ?? v?.tipo ?? tipos[0]);
  const deRecorrencia = Boolean(l?.recorrencia_id);

  const seletor = l || tipos.length === 1 ? (
    <input type="hidden" name="tipo" value={tipo} />
  ) : (
    <fieldset className="flex flex-wrap gap-2 text-sm">
      <legend className="sr-only">Tipo</legend>
      {tipos.map((t) => (
        <label key={t} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 ${tipo === t ? "border-emerald-700 bg-emerald-50 dark:bg-emerald-950" : "border-zinc-300 dark:border-zinc-700"}`}>
          <input type="radio" name="tipo" value={t} checked={tipo === t} onChange={() => setTipo(t)} />
          {ROTULOS[t]}
        </label>
      ))}
    </fieldset>
  );

  // Dívida tem formulário próprio: escolhe a dívida e o valor vem da próxima parcela
  if (!l && tipo === "pagamento_divida") {
    return <FormularioPagarDivida seletor={seletor} dividas={opcoes.dividas ?? []} contas={opcoes.contasPote} hoje={hoje} />;
  }

  return (
    <form action={acao} className="flex flex-col gap-4">
      {l && <input type="hidden" name="id" value={l.id} />}
      {seletor}

      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Descrição" id={`${p}-descricao`} name="descricao" required maxLength={120}
          placeholder={tipo === "despesa" ? "Ex.: Mercado" : tipo === "receita" ? "Ex.: Venda no Mercado Livre" : "Ex.: Dinheiro livre do mês"}
          defaultValue={v?.descricao ?? l?.descricao ?? ""} />
        <Campo rotulo="Valor (R$)" id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor ?? valorParaCampo(l?.valor)} />
        <Campo rotulo="Data" id={`${p}-data`} name="data" type="date" required defaultValue={v?.data ?? l?.data ?? hoje} />

        {tipo !== "receita" && (
          <Selecao rotulo="Saiu da conta" id={`${p}-origem`} name="conta_origem_id" required
            defaultValue={v?.conta_origem_id ?? l?.conta_origem_id ?? ""}>
            <option value="" disabled>Escolha</option>
            <Opcoes opcoes={opcoes.contasPote} />
          </Selecao>
        )}
        {tipo !== "despesa" && (
          <Selecao rotulo="Entrou na conta" id={`${p}-destino`} name="conta_destino_id" required
            defaultValue={v?.conta_destino_id ?? l?.conta_destino_id ?? ""}>
            <option value="" disabled>Escolha</option>
            <Opcoes opcoes={tipo === "transferencia" ? opcoes.contasComLivre : opcoes.contasPote} />
          </Selecao>
        )}
        {tipo !== "transferencia" && (
          <Selecao rotulo="Categoria" id={`${p}-categoria`} name="categoria_id" required
            defaultValue={v?.categoria_id ?? l?.categoria_id ?? ""}>
            <option value="" disabled>Escolha</option>
            <Opcoes opcoes={tipo === "receita" ? opcoes.categoriasReceita : opcoes.categoriasDespesa} />
          </Selecao>
        )}
        {tipo === "receita" && !deRecorrencia && (
          <Selecao rotulo="Tipo de entrada" id={`${p}-natureza`} name="natureza_receita"
            defaultValue={v?.natureza_receita ?? l?.natureza_receita ?? "avulsa"}>
            <option value="avulsa">Outra entrada (um freela, um presente…)</option>
            <option value="variavel">Renda que varia todo mês (vendas, comissões…)</option>
          </Selecao>
        )}
        <Campo rotulo="Observação (opcional)" id={`${p}-obs`} name="observacao" maxLength={500}
          defaultValue={v?.observacao ?? l?.observacao ?? ""} />
        {/* Na edição, o comprovante é anexado ou trocado em "Comprovante", na lista */}
        {!l && <CampoComprovante />}
      </div>

      {tipo === "transferencia" && (
        <Dica>Transferência entre contas da carteira não é receita nem despesa. Para a conta livre de alguém, é o dinheiro livre do mês.</Dica>
      )}
      {tipo === "receita" && !deRecorrencia && (
        <Dica>Salário e o que vocês esperam receber são cadastrados uma vez em Contas do mês › A receber.</Dica>
      )}
      {deRecorrencia && <Dica>Este lançamento veio de Contas do mês (a pagar ou a receber) e continua no mês em que foi pago ou recebido.</Dica>}
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : l ? "Salvar alterações" : "Registrar"}
      </Botao>
    </form>
  );
}

/**
 * Novo lançamento › Dívida. Pagar dívida não é despesa: abate o saldo dela. O sistema vê se a dívida
 * escolhida é parcelada (sugere a próxima parcela, "parcela 5 de 10") ou não (pede quanto pagou).
 */
function FormularioPagarDivida({ seletor, dividas, contas, hoje }: { seletor: ReactNode; dividas: OpcaoDivida[]; contas: Opcao[]; hoje: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(pagarDividaEscolhida, undefined);
  const p = useId();
  const v = estado?.valores;
  const [escolhida, setEscolhida] = useState<string>(v?.divida_id ?? "");
  const d = dividas.find((x) => x.valor === escolhida);

  return (
    <form action={acao} className="flex flex-col gap-4">
      {seletor}
      {dividas.length === 0 ? (
        <Dica>Nenhuma dívida em aberto. Cadastre em Dívidas.</Dica>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Selecao rotulo="Dívida" id={`${p}-divida`} name="divida_id" required value={escolhida} onChange={(e) => setEscolhida(e.target.value)}>
            <option value="" disabled>Escolha</option>
            {dividas.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </Selecao>
          {/* key: ao trocar de dívida, valor e descrição voltam ao sugerido dela */}
          <Campo key={`valor-${escolhida}`} rotulo={d?.parcela ? `Parcela ${d.parcela} (R$)` : "Quanto pagou (R$)"} id={`${p}-valor`} name="valor"
            required inputMode="decimal" placeholder="0,00"
            defaultValue={v?.divida_id === escolhida && v?.valor ? v.valor : valorParaCampo(d?.proxima)} />
          <Campo rotulo="Data" id={`${p}-data`} name="data" type="date" required max={hoje} defaultValue={v?.data ?? hoje} />
          <Selecao rotulo="Saiu da conta" id={`${p}-conta`} name="conta_id" required defaultValue={v?.conta_id ?? ""}>
            <option value="" disabled>Escolha</option>
            <Opcoes opcoes={contas} />
          </Selecao>
          <Campo key={`descricao-${escolhida}`} rotulo="Descrição" id={`${p}-descricao`} name="descricao" maxLength={120}
            defaultValue={v?.divida_id === escolhida && v?.descricao ? v.descricao : d ? `Pagamento ${d.rotulo}` : ""} />
          <CampoComprovante />
        </div>
      )}
      {d && (
        <Dica>
          {d.parcela ? `Parcelada: esta é a parcela ${d.parcela}.` : "Sem parcelas: informe quanto pagou."} Saldo da dívida: {brl(d.saldo)}.
          {" "}Pagar dívida não é despesa: abate o saldo dela e aparece separado das despesas do mês.
        </Dica>
      )}
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente || dividas.length === 0} className="self-start">{pendente ? "Registrando…" : "Registrar pagamento"}</Botao>
    </form>
  );
}
