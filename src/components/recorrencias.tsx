"use client";

/**
 * Formulários das recorrências (contas fixas, contas mensais e rendas fixas):
 * cadastrar/editar, pagar/receber no mês, novo valor a partir de um mês e remover.
 */

import { useActionState, useId, useState } from "react";
import { Botao, Campo, Dica, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { salvarRecorrencia } from "@/lib/acoes-recorrencias";
import { DIAS_DO_MES, type Opcao } from "@/lib/cadastros";
import type { Recorrencia } from "@/lib/dados";
import { valorParaCampo } from "@/lib/format";

type Acao = (estado: EstadoForm, formData: FormData) => Promise<EstadoForm>;

function Opcoes({ opcoes, vazia }: { opcoes: Opcao[]; vazia?: string }) {
  return (
    <>
      {vazia !== undefined && <option value="">{vazia}</option>}
      {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
    </>
  );
}

function Retorno({ estado }: { estado: EstadoForm }) {
  return (
    <>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
    </>
  );
}

// ---------------------------------------------------------------- cadastrar / editar

type PropsRecorrencia = {
  recorrencia?: Recorrencia;
  tipo: "receita" | "despesa";
  natureza: "fixa" | "variavel";
  categorias: Opcao[];
  contas: Opcao[];
  cartoes: Opcao[];
  membros: Opcao[];
  usuarioId: string;
  /** mês sugerido para o início ("AAAA-MM") */
  mesPadrao: string;
};

export function FormularioRecorrencia(props: PropsRecorrencia) {
  const { recorrencia: r, tipo, natureza, categorias, contas, cartoes, membros, usuarioId, mesPadrao } = props;
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarRecorrencia, undefined);
  const p = useId();
  const v = estado?.valores;
  const [forma, setForma] = useState<string>(r?.forma ?? v?.forma ?? "conta");
  const receita = tipo === "receita";

  return (
    <form action={acao} className="flex flex-col gap-4">
      {r ? <input type="hidden" name="id" value={r.id} /> : (
        <>
          <input type="hidden" name="tipo" value={tipo} />
          <input type="hidden" name="natureza" value={natureza} />
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Descrição" id={`${p}-descricao`} name="descricao" required maxLength={80}
          placeholder={receita ? "Ex.: Salário" : natureza === "fixa" ? "Ex.: Aluguel" : "Ex.: Luz"}
          defaultValue={v?.descricao ?? r?.descricao ?? ""} />
        <Selecao rotulo="Categoria" id={`${p}-categoria`} name="categoria_id" required defaultValue={v?.categoria_id ?? r?.categoria_id ?? ""}>
          <option value="" disabled>{categorias.length ? "Escolha" : "Cadastre uma categoria em Configurações"}</option>
          <Opcoes opcoes={categorias} />
        </Selecao>
        {!r && natureza === "fixa" && (
          <Campo rotulo="Valor (R$)" id={`${p}-valor`} name="valor_previsto" required inputMode="decimal" placeholder="0,00"
            defaultValue={v?.valor_previsto ?? ""} />
        )}
        <Selecao rotulo={receita ? "Dia em que costuma entrar" : "Dia de vencimento"} id={`${p}-dia`} name="dia_vencimento" required
          defaultValue={v?.dia_vencimento ?? r?.dia_vencimento ?? ""}>
          <option value="" disabled>Escolha</option>
          {DIAS_DO_MES.map((d) => <option key={d} value={d}>{d}</option>)}
        </Selecao>
        {!receita && !r && (
          <Selecao rotulo="Paga com" id={`${p}-forma`} name="forma" value={forma} onChange={(e) => setForma(e.target.value)}>
            <option value="conta">Conta (Pix, boleto, débito)</option>
            <option value="cartao">Cartão de crédito</option>
          </Selecao>
        )}
        {forma === "conta" ? (
          <Selecao rotulo={receita ? "Conta onde entra" : "Conta que costuma pagar (opcional)"} id={`${p}-conta`} name="conta_id"
            required={receita} defaultValue={v?.conta_id ?? r?.conta_id ?? ""}>
            <Opcoes opcoes={contas} vazia={receita ? "Escolha" : "Escolher na hora de pagar"} />
          </Selecao>
        ) : (
          <>
            <Selecao rotulo="Cartão" id={`${p}-cartao`} name="cartao_id" required defaultValue={v?.cartao_id ?? r?.cartao_id ?? ""}>
              <option value="" disabled>{cartoes.length ? "Escolha" : "Cadastre um cartão em Configurações"}</option>
              <Opcoes opcoes={cartoes} />
            </Selecao>
            <Selecao rotulo="Quem usa" id={`${p}-responsavel`} name="responsavel_id"
              defaultValue={v?.responsavel_id ?? r?.responsavel_id ?? usuarioId}>
              <Opcoes opcoes={membros} />
            </Selecao>
          </>
        )}
        <Campo rotulo="Aparece a partir de" id={`${p}-inicio`} name="inicio_mes" type="month" required
          defaultValue={v?.inicio_mes ?? (r ? r.inicio_mes.slice(0, 7) : mesPadrao)} />
      </div>
      {r && natureza === "fixa" && <Dica>Para mudar o valor, use &quot;Novo valor a partir de&quot;: os meses anteriores ficam como estavam.</Dica>}
      {!r && natureza === "variavel" && <Dica>Conta mensal não tem valor fixo: aparece todo mês como lembrete e você digita o valor ao pagar.</Dica>}
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : r ? "Salvar alterações" : receita ? "Cadastrar renda" : "Cadastrar conta"}
      </Botao>
    </form>
  );
}

// ---------------------------------------------------------------- pagar / receber

type PropsPagamento = {
  acao: Acao;
  tipo: "receita" | "despesa";
  forma: "conta" | "cartao";
  descricao: string;
  valorPadrao: string;
  dataPadrao: string;
  contaPadrao: string | null;
  contas: Opcao[];
  /** "Nubank · quem usa: Leo" (pagamento no cartão) */
  cartao?: string;
  dica?: string;
  /** texto do botão (padrão: Confirmar pagamento/recebimento) */
  botao?: string;
};

export function FormularioPagamento({ acao: acaoServidor, tipo, forma, descricao, valorPadrao, dataPadrao, contaPadrao, contas, cartao, dica, botao }: PropsPagamento) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  const v = estado?.valores;
  const receita = tipo === "receita";
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Valor (R$)" id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor ?? valorPadrao} />
        <Campo rotulo={receita ? "Data em que entrou" : "Data do pagamento"} id={`${p}-data`} name="data" type="date" required
          defaultValue={v?.data ?? dataPadrao} />
        {forma === "conta" ? (
          <Selecao rotulo={receita ? "Conta onde entrou" : "Conta de onde saiu"} id={`${p}-conta`} name="conta_id" required
            defaultValue={v?.conta_id ?? contaPadrao ?? ""}>
            <option value="" disabled>Escolha</option>
            <Opcoes opcoes={contas} />
          </Selecao>
        ) : (
          <Campo rotulo="Cartão (compra 1×)" id={`${p}-cartao`} readOnly value={cartao ?? ""} />
        )}
        <Campo rotulo="Descrição" id={`${p}-descricao`} name="descricao" maxLength={120} defaultValue={v?.descricao ?? descricao} />
      </div>
      {dica && <Dica>{dica}</Dica>}
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Registrando…" : botao ?? (receita ? "Confirmar recebimento" : "Confirmar pagamento")}
      </Botao>
    </form>
  );
}

// ---------------------------------------------------------------- novo valor a partir de

export function FormularioReajuste({ acao: acaoServidor, valorAtual, mesPadrao }: { acao: Acao; valorAtual: string | number | null; mesPadrao: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  const v = estado?.valores;
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Novo valor (R$)" id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder={valorParaCampo(valorAtual)}
          defaultValue={v?.valor ?? ""} />
        <Campo rotulo="Vale a partir de" id={`${p}-mes`} name="mes" type="month" required defaultValue={v?.mes ?? mesPadrao} />
      </div>
      <Dica>Os meses anteriores continuam com o valor antigo ({valorParaCampo(valorAtual)}).</Dica>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : "Salvar novo valor"}</Botao>
    </form>
  );
}

// ---------------------------------------------------------------- remover

export function FormularioRemocao({ acao: acaoServidor, mesPadrao, dica }: { acao: Acao; mesPadrao: string; dica: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  const v = estado?.valores;
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Campo rotulo="Último mês em que aparece" id={`${p}-ultimo`} name="ultimo_mes" type="month" required
        defaultValue={v?.ultimo_mes ?? mesPadrao} />
      <Dica>{dica}</Dica>
      <Retorno estado={estado} />
      <Botao type="submit" variante="secundario" disabled={pendente} className="self-start">{pendente ? "Removendo…" : "Remover"}</Botao>
    </form>
  );
}
