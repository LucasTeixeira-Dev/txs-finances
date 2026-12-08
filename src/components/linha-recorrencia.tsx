import { Etiqueta, Expansivel } from "@/components/ui";
import { FormularioExclusao, FormularioPagamento, FormularioReajuste, FormularioRecorrencia, FormularioRemocao } from "@/components/recorrencias";
import { excluirRecorrencia, pagarRecorrencia, reajustarRecorrencia, removerRecorrencia } from "@/lib/acoes-recorrencias";
import { opcoesCategoria, opcoesConta, ROTULO_SITUACAO, type Opcao } from "@/lib/cadastros";
import { getCartoes, getCategorias, getContas, getMembros, getUsuario, type RecorrenciaMes } from "@/lib/dados";
import { brl, dataBR, dataSugerida, hojeISO, mesParam, nomeMes, num, somarMeses, valorParaCampo } from "@/lib/format";

export type Contexto = {
  competencia: string;
  hoje: string;
  usuarioId: string;
  nomes: { categoria: Map<string, string>; conta: Map<string, string>; cartao: Map<string, string>; membro: Map<string, string> };
  opcoes: { categorias: Opcao[]; contas: Opcao[]; cartoes: Opcao[]; membros: Opcao[] };
};

/** Nomes e opções dos cadastros para as linhas e formulários de recorrência de um tipo. */
export async function carregarContexto(casaId: string, competencia: string, tipo: "receita" | "despesa"): Promise<Contexto> {
  const [usuario, categorias, contas, cartoes, membros] = await Promise.all([
    getUsuario(), getCategorias(casaId), getContas(casaId), getCartoes(casaId), getMembros(casaId),
  ]);
  return {
    competencia,
    hoje: hojeISO(),
    usuarioId: usuario.id,
    nomes: {
      categoria: new Map(categorias.map((c) => [c.id, c.nome])),
      conta: new Map(contas.map((c) => [c.id, c.rotulo])),
      cartao: new Map(cartoes.map((k) => [k.id, k.rotulo])),
      membro: new Map(membros.map((m) => [m.usuario_id, m.nome])),
    },
    opcoes: {
      categorias: opcoesCategoria(categorias, tipo),
      contas: opcoesConta(contas),
      cartoes: cartoes.filter((k) => k.ativo).map((k) => ({ valor: k.id, rotulo: k.rotulo })),
      membros: membros.map((m) => ({ valor: m.usuario_id, rotulo: m.nome })),
    },
  };
}

/**
 * Uma conta a pagar ou a receber no mês: situação (C14) e as ações Pagar/Receber, Editar,
 * Novo valor (fixa), Remover (fixa e variável: a partir de um mês) e Excluir (avulsa: existe num mês só).
 */
export function LinhaRecorrencia({ r, ctx }: { r: RecorrenciaMes; ctx: Contexto }) {
  const receita = r.tipo === "receita";
  const feita = r.situacao === "paga" || r.situacao === "recebida";
  const fixa = r.natureza === "fixa";
  const avulsa = r.natureza === "avulsa";
  const comValor = r.natureza !== "variavel"; // fixa e avulsa têm valor previsto
  const mes = mesParam(ctx.competencia);
  const onde = r.forma === "cartao"
    ? `cartão ${ctx.nomes.cartao.get(r.cartao_id ?? "") ?? "—"}${r.responsavel_id ? ` · quem usa: ${ctx.nomes.membro.get(r.responsavel_id) ?? "—"}` : ""}`
    : r.conta_id ? `conta ${ctx.nomes.conta.get(r.conta_id) ?? "—"}` : "conta a escolher ao pagar";
  const diferenca = num(r.diferenca);

  return (
    <li className="flex flex-col gap-3 py-3">
      <div className="flex flex-col gap-1 text-sm">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {r.descricao}
          <Etiqueta>{ROTULO_SITUACAO[r.situacao]}</Etiqueta>
          {r.situacao === "atrasada" && <span className="text-xs text-red-700 dark:text-red-400">{receita ? "devia ter entrado em" : "venceu em"} {dataBR(r.vencimento)}</span>}
        </span>
        <span className="text-zinc-500">
          {ctx.nomes.categoria.get(r.categoria_id) ?? "—"} · {receita ? "entra" : "vence"} {avulsa ? "em" : "dia"} {dataBR(r.vencimento)} · {onde}
        </span>
        <span className="tabular-nums">
          {comValor ? <>Previsto <strong>{brl(r.valor_previsto)}</strong></> : (
            r.ultimo_valor !== null
              ? <>Último valor <strong>{brl(r.ultimo_valor)}</strong> <span className="text-zinc-500">({r.ultimo_mes ? nomeMes(r.ultimo_mes) : "—"})</span></>
              : <span className="text-zinc-500">{receita ? "Sem recebimento anterior" : "Sem pagamento anterior"}</span>
          )}
          {feita && <> · {receita ? "Recebido" : "Pago"} <strong>{brl(r.valor_realizado)}</strong></>}
          {feita && comValor && diferenca !== null && diferenca !== 0 && (
            <span className="text-zinc-500"> ({diferenca > 0 ? "+" : "−"}{brl(Math.abs(diferenca))} do previsto)</span>
          )}
        </span>
      </div>

      <div className="flex flex-wrap items-start gap-2">
        {!feita && (
          <Expansivel rotulo={receita ? "Receber" : "Pagar"} destaque>
            <FormularioPagamento
              acao={pagarRecorrencia.bind(null, r.recorrencia_id, ctx.competencia)}
              tipo={r.tipo}
              forma={r.forma}
              descricao={r.descricao}
              valorPadrao={comValor ? valorParaCampo(r.valor_previsto) : ""}
              dataPadrao={dataSugerida(ctx.competencia, r.vencimento, ctx.hoje)}
              contaPadrao={r.conta_id}
              contas={ctx.opcoes.contas}
              cartao={r.forma === "cartao" ? onde.replace(/^cartão /, "") : undefined}
              dica={!comValor && r.ultimo_valor !== null ? `Referência: ${brl(r.ultimo_valor)} no último ${receita ? "recebimento" : "pagamento"}.` : undefined}
            />
          </Expansivel>
        )}
        <Expansivel rotulo="Editar">
          <FormularioRecorrencia
            recorrencia={r.cadastro}
            tipo={r.tipo}
            natureza={r.natureza}
            categorias={ctx.opcoes.categorias}
            contas={ctx.opcoes.contas}
            cartoes={ctx.opcoes.cartoes}
            membros={ctx.opcoes.membros}
            usuarioId={ctx.usuarioId}
            mesPadrao={mes}
          />
        </Expansivel>
        {fixa && (
          <Expansivel rotulo="Novo valor a partir de…">
            <FormularioReajuste acao={reajustarRecorrencia.bind(null, r.recorrencia_id)} valorAtual={r.valor_previsto} mesPadrao={mes} />
          </Expansivel>
        )}
        {avulsa ? (
          <Expansivel rotulo="Excluir">
            <FormularioExclusao
              acao={excluirRecorrencia.bind(null, r.recorrencia_id)}
              dica={feita
                ? `Ela já foi ${receita ? "recebida" : "paga"}: cancele o lançamento em Lançamentos antes de excluir.`
                : "Ela some deste mês. Não dá para desfazer."}
            />
          </Expansivel>
        ) : (
          <Expansivel rotulo="Remover">
            <FormularioRemocao
              acao={removerRecorrencia.bind(null, r.recorrencia_id)}
              // Já paga neste mês: aparece até este mês. Senão, até o mês anterior.
              mesPadrao={feita ? mes : mesParam(somarMeses(ctx.competencia, -1))}
              dica="Os meses anteriores continuam no histórico. Se ela nunca apareceu antes, sai de vez."
            />
          </Expansivel>
        )}
      </div>
    </li>
  );
}
