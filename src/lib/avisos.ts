/**
 * Avisos de vencimento dentro da plataforma (sem push, sem cron).
 * Calculados na hora a partir do que já existe: contas do mês (C14), faturas em aberto e
 * dívidas com dia de vencimento. Pagou, o aviso some sozinho. Contas e parcelas de dívida trazem
 * o Confirmar pagamento; "Não foi cobrada este mês" e "Lembrar amanhã" ficam em ajustes_mes.
 * Aqui só a regra (pura, testada); a busca dos dados fica em dados.ts.
 */

export const DIAS_ANTES = 5;   // avisa a partir de 5 dias antes
export const DIAS_ATRASO = 30; // e continua avisando o que venceu há até 30 dias

export type TipoAviso = "conta" | "fatura" | "divida";

export type ItemVencimento = {
  tipo: TipoAviso;
  id: string;
  nome: string;
  vencimento: string; // AAAA-MM-DD
  valor: number | null;
  /** conta variável: o valor é uma estimativa (o planejado ou, sem ele, o último pago) */
  estimado?: "planejado" | "último valor";
  href: string;
  /** contas a pagar e parcelas de dívida: o que o "Confirmar pagamento" precisa (faturas não têm) */
  confirmacao?: Confirmacao;
};

/** Dados para confirmar o pagamento direto do aviso (Para confirmar). */
export type Confirmacao = {
  alvo: "conta" | "divida";
  /** recorrência ou dívida */
  id: string;
  /** mês da conta ou da parcela (AAAA-MM-01) */
  competencia: string;
  descricao: string;
  /** valor sugerido: o da conta, o planejado da variável ou a parcela combinada */
  valor: number | null;
  /** variável: pede o valor real pago */
  variavel: boolean;
  forma: "conta" | "cartao";
  /** conta cadastrada para pagar (null: escolhe na hora) */
  contaId: string | null;
};

/** Marcações do mês (tabela ajustes_mes): "Não foi cobrada este mês" e "Lembrar amanhã". */
export type AjusteMes = {
  recorrencia_id: string | null; divida_id: string | null; competencia: string;
  nao_cobrada: boolean; lembrar_em: string | null;
};

/**
 * Confirmar com 1 clique (sem formulário): conta fixa ou avulsa, com valor, com a conta (ou o cartão)
 * já cadastrada e ainda não vencida (a data de pagamento é hoje). Variável, sem conta, parcela de dívida
 * ou já vencida (a pessoa informa a data) abrem o formulário curto.
 */
export function confirmaComUmClique(c: Confirmacao, dias: number): boolean {
  return c.alvo === "conta" && !c.variavel && c.valor !== null && dias >= 0 && (c.forma === "cartao" || c.contaId !== null);
}

/** Tira o que foi marcado como não cobrado no mês e o que foi adiado ("Lembrar amanhã") para depois de hoje. */
export function aplicarAjustes(itens: ItemVencimento[], ajustes: AjusteMes[], hoje: string): ItemVencimento[] {
  const chave = (alvo: string, id: string, competencia: string) => `${alvo}|${id}|${competencia.slice(0, 7)}`;
  const esconder = new Set(ajustes
    .filter((a) => a.nao_cobrada || (a.lembrar_em !== null && a.lembrar_em > hoje))
    .map((a) => a.recorrencia_id ? chave("conta", a.recorrencia_id, a.competencia) : chave("divida", a.divida_id ?? "", a.competencia)));
  return itens.filter((i) => !i.confirmacao || !esconder.has(chave(i.confirmacao.alvo, i.confirmacao.id, i.confirmacao.competencia)));
}

export type Aviso = ItemVencimento & { dias: number; quando: string };

const SUJEITO: Record<TipoAviso, string> = { conta: "Sua conta", fatura: "Sua fatura", divida: "Sua dívida" };

/** Dias de hoje até a data (negativo = já passou). Datas AAAA-MM-DD, sem fuso. */
export function diasAte(hoje: string, data: string): number {
  const utc = (d: string) => { const [a, m, dia] = d.slice(0, 10).split("-").map(Number); return Date.UTC(a, m - 1, dia); };
  return Math.round((utc(data) - utc(hoje)) / 86_400_000);
}

/** "vence hoje", "vence amanhã", "vence daqui 3 dias", "venceu ontem", "venceu há 4 dias". */
export function quandoVence(dias: number): string {
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  if (dias > 1) return `vence daqui ${dias} dias`;
  if (dias === -1) return "venceu ontem";
  return `venceu há ${-dias} dias`;
}

export function sujeito(tipo: TipoAviso): string {
  return SUJEITO[tipo];
}

/** "Sua conta Aluguel vence amanhã" (texto corrido, para leitores de tela e testes). */
export function fraseAviso(a: Pick<Aviso, "tipo" | "nome" | "dias">): string {
  return `${SUJEITO[a.tipo]} ${a.nome} ${quandoVence(a.dias)}`;
}

/** Fica com o que vence nos próximos 5 dias ou venceu há até 30; o mais atrasado primeiro. */
export function montarAvisos(itens: ItemVencimento[], hoje: string): Aviso[] {
  const vistos = new Set<string>();
  return itens
    .map((i) => ({ ...i, dias: diasAte(hoje, i.vencimento) }))
    .filter((a) => a.dias <= DIAS_ANTES && a.dias >= -DIAS_ATRASO)
    .filter((a) => {
      const chave = `${a.tipo}|${a.id}|${a.vencimento}`;
      if (vistos.has(chave)) return false;
      vistos.add(chave);
      return true;
    })
    .map((a) => ({ ...a, quando: quandoVence(a.dias) }))
    .sort((x, y) => x.dias - y.dias || x.nome.localeCompare(y.nome, "pt-BR"));
}

// ---------------------------------------------------------------- de cada fonte para ItemVencimento

const numero = (v: unknown): number | null => (v === null || v === undefined || v === "" ? null : Number(v));
const mesDe = (data: string) => data.slice(0, 7);

/** Contas a pagar (fixas, variáveis e avulsas) ainda não pagas, de fn_recorrencias_mes. */
export function itensContas(linhas: {
  recorrencia_id: string; descricao: string; tipo: "receita" | "despesa"; natureza: "fixa" | "variavel" | "avulsa";
  valor_previsto: unknown; ultimo_valor: unknown; vencimento: string; situacao: string;
  forma?: "conta" | "cartao"; conta_id?: string | null;
}[]): ItemVencimento[] {
  return linhas
    .filter((r) => r.tipo === "despesa" && (r.situacao === "pendente" || r.situacao === "atrasada"))
    .map((r) => {
      const variavel = r.natureza === "variavel";
      const planejado = numero(r.valor_previsto); // variável antiga, sem planejado: usa o último pago
      const estimado = !variavel ? undefined : planejado !== null ? "planejado" as const : "último valor" as const;
      const valor = planejado ?? (variavel ? numero(r.ultimo_valor) : null);
      return {
        tipo: "conta" as const, id: r.recorrencia_id, nome: r.descricao, vencimento: r.vencimento,
        valor, estimado,
        href: `/contas/pagar?mes=${mesDe(r.vencimento)}`,
        confirmacao: {
          alvo: "conta" as const, id: r.recorrencia_id, competencia: `${mesDe(r.vencimento)}-01`, descricao: r.descricao,
          valor, variavel, forma: r.forma ?? "conta", contaId: r.conta_id ?? null,
        },
      };
    });
}

/** Faturas com valor em aberto (vw_faturas). */
export function itensFaturas(faturas: {
  id: string; cartao: string; competencia: string; data_vencimento: string; falta_pagar: unknown;
}[]): ItemVencimento[] {
  return faturas
    .filter((f) => (numero(f.falta_pagar) ?? 0) > 0)
    .map((f) => ({
      tipo: "fatura" as const, id: f.id, nome: f.cartao, vencimento: f.data_vencimento,
      valor: numero(f.falta_pagar), href: `/cartoes?mes=${mesDe(f.competencia)}`,
    }));
}

/** Dia do vencimento no mês, sem passar do último dia (31 em fevereiro → 28/29). */
export function diaNoMes(competencia: string, dia: number): string {
  const [a, m] = competencia.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m, 0)).getUTCDate();
  return `${a}-${String(m).padStart(2, "0")}-${String(Math.min(dia, ultimo)).padStart(2, "0")}`;
}

/**
 * Dívidas em aberto com dia de vencimento: um vencimento por mês, enquanto não houver pagamento
 * naquele mês. Não avisa vencimentos de antes do início da dívida.
 */
export function itensDividas(
  dividas: { id: string; credor: string; dia_vencimento: number | null; data_inicio: string; parcela_combinada: unknown; quitada: boolean }[],
  pagamentos: { divida_id: string; competencia: string }[],
  meses: string[],
): ItemVencimento[] {
  const pagas = new Set(pagamentos.map((p) => `${p.divida_id}|${mesDe(p.competencia)}`));
  return dividas
    .filter((d) => !d.quitada && d.dia_vencimento)
    .flatMap((d) => meses
      .map((m) => ({ m, vencimento: diaNoMes(m, d.dia_vencimento!) }))
      .filter(({ m, vencimento }) => vencimento > d.data_inicio.slice(0, 10) && !pagas.has(`${d.id}|${mesDe(m)}`))
      .map(({ m, vencimento }) => ({
        tipo: "divida" as const, id: d.id, nome: d.credor, vencimento,
        valor: numero(d.parcela_combinada), href: "/dividas",
        confirmacao: {
          alvo: "divida" as const, id: d.id, competencia: `${mesDe(m)}-01`, descricao: `Pagamento ${d.credor}`,
          valor: numero(d.parcela_combinada), variavel: false, forma: "conta" as const, contaId: null,
        },
      })));
}
