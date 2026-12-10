"use client";

/**
 * Formulários das contas a pagar e a receber (fixa, variável e avulsa):
 * cadastrar/editar, pagar/receber no mês, novo valor a partir de um mês, remover e excluir.
 */

import { useActionState, useId, useState } from "react";
import { CampoComprovante } from "@/components/comprovante";
import { Botao, Campo, Dica, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { salvarRecorrencia } from "@/lib/acoes-recorrencias";
import { DIAS_DO_MES, TIPOS_RECORRENCIA, type Opcao } from "@/lib/cadastros";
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

type Natureza = "fixa" | "variavel" | "avulsa";

const EXEMPLO: Record<"receita" | "despesa", Record<Natureza, string>> = {
  receita: { fixa: "Ex.: Salário", variavel: "Ex.: Comissão", avulsa: "Ex.: Freela do site" },
  despesa: { fixa: "Ex.: Aluguel", variavel: "Ex.: Luz", avulsa: "Ex.: IPVA" },
};

type PropsRecorrencia = {
  recorrencia?: Recorrencia;
  tipo: "receita" | "despesa";
  /** tipo já escolhido (edição); no cadastro novo, a pessoa escolhe */
  natureza?: Natureza;
  categorias: Opcao[];
  contas: Opcao[];
  cartoes: Opcao[];
  membros: Opcao[];
  usuarioId: string;
  /** mês sugerido para o início ("AAAA-MM") */
  mesPadrao: string;
};

/** Cadastro de uma conta a pagar ou a receber: fixa, variável ou avulsa. */
export function FormularioRecorrencia(props: PropsRecorrencia) {
  const { recorrencia: r, tipo, categorias, contas, cartoes, membros, usuarioId, mesPadrao } = props;
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarRecorrencia, undefined);
  const p = useId();
  const v = estado?.valores;
  const [forma, setForma] = useState<string>(r?.forma ?? v?.forma ?? "conta");
  const [natureza, setNatureza] = useState<Natureza>(r?.natureza ?? props.natureza ?? (v?.natureza as Natureza | undefined) ?? "fixa");
  const receita = tipo === "receita";
  const avulsa = natureza === "avulsa";
  // Conta variável a pagar tem valor planejado (estimativa). A renda variável segue sem valor.
  const variavelPagar = natureza === "variavel" && !receita;
  // Cadastro novo: fixa e variável a pagar pedem o valor. Edição: a avulsa muda o valor aqui;
  // a variável antiga, sem planejado, pode receber um (uma vez; depois, "Novo valor a partir de").
  const pedeValor = avulsa || (!r && (natureza === "fixa" || variavelPagar)) || (!!r && variavelPagar && r.valor_previsto === null);
  const dataAvulsa = r && r.natureza === "avulsa" ? `${r.inicio_mes.slice(0, 7)}-${String(r.dia_vencimento).padStart(2, "0")}` : "";

  return (
    <form action={acao} className="flex flex-col gap-4">
      {r ? <input type="hidden" name="id" value={r.id} /> : <input type="hidden" name="tipo" value={tipo} />}
      {!r && (
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium text-zinc-700 dark:text-zinc-300">Tipo</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {TIPOS_RECORRENCIA.map((t) => (
              <label key={t.valor} className={`flex cursor-pointer items-start gap-2 rounded-lg border px-3 py-2 ${
                natureza === t.valor ? "border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40" : "border-zinc-300 dark:border-zinc-700"}`}>
                <input type="radio" name="natureza" value={t.valor} checked={natureza === t.valor}
                  onChange={() => setNatureza(t.valor)} className="mt-0.5 accent-emerald-700" />
                <span className="flex flex-col">
                  <span className="font-medium">{t.rotulo}</span>
                  <span className="text-xs text-zinc-500">{t.explica}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Descrição" id={`${p}-descricao`} name="descricao" required maxLength={80}
          placeholder={EXEMPLO[tipo][natureza]} defaultValue={v?.descricao ?? r?.descricao ?? ""} />
        <Selecao rotulo="Categoria" id={`${p}-categoria`} name="categoria_id" required defaultValue={v?.categoria_id ?? r?.categoria_id ?? ""}>
          <option value="" disabled>{categorias.length ? "Escolha" : "Cadastre uma categoria em Configurações"}</option>
          <Opcoes opcoes={categorias} />
        </Selecao>
        {pedeValor && (
          <Campo rotulo={variavelPagar ? "Valor planejado (R$)" : "Valor (R$)"} id={`${p}-valor`} name="valor_previsto"
            required={!r || avulsa} inputMode="decimal" placeholder={variavelPagar ? "Quanto costuma vir" : "0,00"}
            defaultValue={v?.valor_previsto ?? (r ? valorParaCampo(r.valor_previsto) : "")} />
        )}
        {avulsa ? (
          <Campo rotulo={receita ? "Data em que deve entrar" : "Data de vencimento"} id={`${p}-vencimento`} name="vencimento"
            type="date" required defaultValue={v?.vencimento ?? dataAvulsa} />
        ) : (
          <Selecao rotulo={receita ? "Dia em que costuma entrar" : "Dia de vencimento"} id={`${p}-dia`} name="dia_vencimento" required
            defaultValue={v?.dia_vencimento ?? r?.dia_vencimento ?? ""}>
            <option value="" disabled>Escolha</option>
            {DIAS_DO_MES.map((d) => <option key={d} value={d}>{d}</option>)}
          </Selecao>
        )}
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
        {!avulsa && (
          <Campo rotulo="Aparece a partir de" id={`${p}-inicio`} name="inicio_mes" type="month" required
            defaultValue={v?.inicio_mes ?? (r ? r.inicio_mes.slice(0, 7) : mesPadrao)} />
        )}
      </div>
      {r && (natureza === "fixa" || (variavelPagar && r.valor_previsto !== null)) && (
        <Dica>Para mudar o valor{variavelPagar ? " planejado" : ""}, use &quot;Novo valor a partir de&quot;: os meses anteriores ficam como estavam.</Dica>
      )}
      {r && variavelPagar && r.valor_previsto === null && (
        <Dica>Informe quanto essa conta costuma vir: o valor planejado entra no planejamento do mês. Ao pagar, você digita o valor real.</Dica>
      )}
      {!r && variavelPagar && (
        <Dica>
          O valor planejado é a sua estimativa e entra no planejamento do mês. Ao pagar, você digita o valor real
          e a tela mostra a diferença.
        </Dica>
      )}
      {!r && natureza === "variavel" && receita && (
        <Dica>Aparece todo mês como lembrete, sem valor: você digita quanto foi ao receber, e o último valor fica de referência. Ela só entra na renda planejada depois de recebida.</Dica>
      )}
      {!r && avulsa && (
        <Dica>Aparece só no mês da data, com o botão {receita ? "Receber" : "Pagar"}{receita ? "" : " e o aviso de vencimento"}. Se já {receita ? "entrou" : "pagou"}, lance direto em Lançamentos.</Dica>
      )}
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : r ? "Salvar alterações" : receita ? "Cadastrar conta a receber" : "Cadastrar conta a pagar"}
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
  /** rótulo do valor (padrão: Valor (R$)); a conta variável usa "Valor real pago (R$)" */
  rotuloValor?: string;
  /** oferece anexar o comprovante (só quando a action grava o arquivo; nunca no cartão) */
  comprovante?: boolean;
};

export function FormularioPagamento({ acao: acaoServidor, tipo, forma, descricao, valorPadrao, dataPadrao, contaPadrao, contas, cartao, dica, botao, rotuloValor, comprovante = false }: PropsPagamento) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  const p = useId();
  const v = estado?.valores;
  const receita = tipo === "receita";
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo={rotuloValor ?? "Valor (R$)"} id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor ?? valorPadrao} />
        {/* botão próprio (Guardar/Resgatar da meta) não é pagamento nem recebimento */}
        <Campo rotulo={botao ? "Data" : receita ? "Data em que entrou" : "Data do pagamento"} id={`${p}-data`} name="data" type="date" required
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
        {comprovante && forma === "conta" && <CampoComprovante />}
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

// ---------------------------------------------------------------- desfazer "Não foi cobrada este mês"

export function BotaoDesfazerNaoCobrada({ acao: acaoServidor }: { acao: () => Promise<EstadoForm> }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(() => acaoServidor(), undefined);
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Botao type="submit" variante="secundario" disabled={pendente} className="self-start">{pendente ? "Desfazendo…" : "Desfazer \"não cobrada\""}</Botao>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
    </form>
  );
}

// ---------------------------------------------------------------- excluir (avulsa)

export function FormularioExclusao({ acao: acaoServidor, dica }: { acao: Acao; dica: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(acaoServidor, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Dica>{dica}</Dica>
      <Retorno estado={estado} />
      <Botao type="submit" variante="secundario" disabled={pendente} className="self-start">{pendente ? "Excluindo…" : "Excluir"}</Botao>
    </form>
  );
}
