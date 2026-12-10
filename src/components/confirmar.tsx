"use client";

/**
 * Botões do aviso de uma conta a pagar ou parcela de dívida: [Confirmar pagamento] [Não confirmar].
 * Confirmar: 1 clique quando tudo é conhecido (fixa/avulsa com conta ou cartão, ainda não vencida),
 * com a data de hoje; senão abre um formulário curto (valor real, conta e, se já venceu, a data).
 * Não confirmar: "Não foi cobrada este mês" ou "Lembrar amanhã".
 */

import { useActionState, useId, useState } from "react";
import { pagarDivida } from "@/app/(app)/dividas/actions";
import { Botao, Campo, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { lembrarAmanha, marcarNaoCobrada } from "@/lib/acoes-confirmar";
import { pagarRecorrencia } from "@/lib/acoes-recorrencias";
import { confirmaComUmClique, type Confirmacao } from "@/lib/avisos";
import type { Opcao } from "@/lib/cadastros";
import { valorParaCampo } from "@/lib/format";

type Props = {
  c: Confirmacao;
  /** dias até o vencimento (negativo = já venceu) */
  dias: number;
  hoje: string;
  /** contas do pote, para escolher de onde saiu */
  contas: Opcao[];
};

const pequeno = "h-8 px-3 text-xs";

export function ConfirmarAviso({ c, dias, hoje, contas }: Props) {
  const [aberto, setAberto] = useState<"pagar" | "nao" | null>(null);
  const umClique = confirmaComUmClique(c, dias);
  const pagar = c.alvo === "conta" ? pagarRecorrencia.bind(null, c.id, c.competencia) : pagarDivida.bind(null, c.id, c.descricao);
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(pagar, undefined);

  return (
    <div className="flex flex-col gap-2 pb-2.5 pl-5">
      <div className="flex flex-wrap items-center gap-2">
        {umClique ? (
          <form action={acao}>
            <input type="hidden" name="valor" value={valorParaCampo(c.valor)} />
            <input type="hidden" name="data" value={hoje} />
            <input type="hidden" name="conta_id" value={c.contaId ?? ""} />
            <input type="hidden" name="descricao" value={c.descricao} />
            <Botao type="submit" disabled={pendente} className={pequeno}>{pendente ? "Registrando…" : "Confirmar pagamento"}</Botao>
          </form>
        ) : (
          <Botao type="button" className={pequeno} aria-expanded={aberto === "pagar"}
            onClick={() => setAberto(aberto === "pagar" ? null : "pagar")}>Confirmar pagamento</Botao>
        )}
        <Botao type="button" variante="secundario" className={pequeno} aria-expanded={aberto === "nao"}
          onClick={() => setAberto(aberto === "nao" ? null : "nao")}>Não confirmar</Botao>
      </div>

      {aberto === "pagar" && !umClique && (
        <FormularioConfirmar c={c} dias={dias} hoje={hoje} contas={contas} acao={acao} pendente={pendente} valores={estado?.valores} />
      )}
      {aberto === "nao" && <NaoConfirmar c={c} />}
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
    </div>
  );
}

/** Formulário curto: valor (real, na variável), conta de onde saiu e, se já venceu, a data do pagamento. */
function FormularioConfirmar({ c, dias, hoje, contas, acao, pendente, valores }: Props & {
  acao: (formData: FormData) => void; pendente: boolean; valores?: Record<string, string>;
}) {
  const p = useId();
  const venceu = dias < 0;
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <input type="hidden" name="descricao" value={c.descricao} />
      {c.alvo === "divida" && <input type="hidden" name="competencia" value={c.competencia} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo rotulo={c.variavel ? "Valor real pago (R$)" : "Valor (R$)"} id={`${p}-valor`} name="valor" required inputMode="decimal"
          placeholder="0,00" defaultValue={valores?.valor ?? valorParaCampo(c.valor)} />
        {c.forma === "conta" && (
          <Selecao rotulo="Conta de onde saiu" id={`${p}-conta`} name="conta_id" required defaultValue={valores?.conta_id ?? c.contaId ?? ""}>
            <option value="" disabled>Escolha</option>
            {contas.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </Selecao>
        )}
        {venceu ? (
          <Campo rotulo="Data do pagamento" id={`${p}-data`} name="data" type="date" required max={hoje} defaultValue={valores?.data ?? hoje} />
        ) : (
          <input type="hidden" name="data" value={hoje} />
        )}
      </div>
      <Botao type="submit" disabled={pendente} className={`${pequeno} self-start`}>{pendente ? "Registrando…" : "Confirmar pagamento"}</Botao>
    </form>
  );
}

function NaoConfirmar({ c }: { c: Confirmacao }) {
  const [estadoNao, naoCobrada, pendenteNao] = useActionState<EstadoForm, FormData>(
    () => marcarNaoCobrada(c.alvo, c.id, c.competencia), undefined);
  const [estadoAmanha, amanha, pendenteAmanha] = useActionState<EstadoForm, FormData>(
    () => lembrarAmanha(c.alvo, c.id, c.competencia), undefined);
  const erro = estadoNao?.erro ?? estadoAmanha?.erro;
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
      <div className="flex flex-wrap gap-2">
        <form action={naoCobrada}>
          <Botao type="submit" variante="secundario" disabled={pendenteNao} className={pequeno}>
            {pendenteNao ? "Salvando…" : "Não foi cobrada este mês"}
          </Botao>
        </form>
        <form action={amanha}>
          <Botao type="submit" variante="secundario" disabled={pendenteAmanha} className={pequeno}>
            {pendenteAmanha ? "Salvando…" : "Lembrar amanhã"}
          </Botao>
        </form>
      </div>
      <p className="text-xs text-zinc-500">
        Não foi cobrada: sai deste mês, do planejado e do disponível
        {c.alvo === "conta" ? " (dá para desfazer em Contas do mês)." : ". Se a parcela for paga depois, o pagamento conta normalmente."}
        {" "}Lembrar amanhã: o aviso volta amanhã.
      </p>
      {erro && <Mensagem tipo="erro">{erro}</Mensagem>}
    </div>
  );
}
