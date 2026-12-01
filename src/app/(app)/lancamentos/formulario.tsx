"use client";

import { useActionState, useId, useState, type MouseEvent } from "react";
import { Botao, Campo, Dica, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Opcao } from "@/lib/cadastros";
import type { Lancamento } from "@/lib/dados";
import { valorParaCampo } from "@/lib/format";
import { salvarLancamento } from "./actions";

type TipoRapido = "despesa" | "receita" | "transferencia";

export type OpcoesLancamento = {
  contasPote: Opcao[];
  contasComLivre: Opcao[];
  categoriasDespesa: Opcao[];
  categoriasReceita: Opcao[];
};

type Props = {
  lancamento?: Lancamento;
  /** tipos oferecidos na criação (a Entrada mensal só oferece receita) */
  tipos?: TipoRapido[];
  opcoes: OpcoesLancamento;
  hoje: string;
};

const ROTULOS: Record<TipoRapido, string> = { despesa: "Despesa (saiu)", receita: "Receita (entrou)", transferencia: "Transferência" };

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

  return (
    <form action={acao} className="flex flex-col gap-4">
      {l && <input type="hidden" name="id" value={l.id} />}
      {l || tipos.length === 1 ? (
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
      )}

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
          <Selecao rotulo="Essa receita é" id={`${p}-natureza`} name="natureza_receita" required
            defaultValue={v?.natureza_receita ?? l?.natureza_receita ?? ""}>
            <option value="" disabled>Escolha</option>
            <option value="variavel">Variável (vendas, comissões…)</option>
            <option value="avulsa">Avulsa (um freela pontual…)</option>
          </Selecao>
        )}
        <Campo rotulo="Observação (opcional)" id={`${p}-obs`} name="observacao" maxLength={500}
          defaultValue={v?.observacao ?? l?.observacao ?? ""} />
      </div>

      {tipo === "transferencia" && (
        <Dica>Transferência entre contas da casa não é receita nem despesa. Para a conta livre de alguém, é o dinheiro livre do mês.</Dica>
      )}
      {tipo === "receita" && !deRecorrencia && (
        <Dica>Salários e outras rendas que se repetem são cadastrados como renda fixa na aba Entrada mensal.</Dica>
      )}
      {deRecorrencia && <Dica>Este lançamento veio de uma conta fixa/mensal ou renda fixa e continua no mês em que foi pago.</Dica>}
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : l ? "Salvar alterações" : "Registrar"}
      </Botao>
    </form>
  );
}

/** Excluir um lançamento (com confirmação). A auditoria guarda o que foi apagado. */
export function ExcluirLancamento({ acao: acaoServidor, descricao }: {
  /** excluirLancamento já ligada ao id (no servidor) */
  acao: (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;
  descricao: string;
}) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  function confirmar(evento: MouseEvent<HTMLButtonElement>) {
    if (!window.confirm(`Excluir o lançamento "${descricao}"?`)) evento.preventDefault();
  }
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Botao type="submit" variante="secundario" disabled={pendente} onClick={confirmar} className="self-start">Excluir</Botao>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
    </form>
  );
}
