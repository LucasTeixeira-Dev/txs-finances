/**
 * Abas da plataforma, na ordem do menu. Cada uma pode ter sub-abas (Contas do mês, Planejamento, Dívidas e metas,
 * Configurações). Exportar fica em Configurações; Como usar é o link "Ajuda" no bloco da conta.
 * `tambem`: outros caminhos em que a aba aparece ativa (Dívidas e metas tem /dividas e /metas).
 */
export const ABAS: readonly { href: string; rotulo: string; tambem?: readonly string[] }[] = [
  { href: "/painel", rotulo: "Início" },
  { href: "/lancamentos", rotulo: "Lançamentos" },
  { href: "/contas", rotulo: "Contas do mês" },
  { href: "/cartoes", rotulo: "Cartões" },
  { href: "/planejamento", rotulo: "Planejamento" },
  { href: "/dividas", rotulo: "Dívidas e metas", tambem: ["/metas"] },
  { href: "/configuracoes", rotulo: "Configurações" },
];

/** Telas que mostram um mês (?mes=AAAA-MM): ao trocar entre elas, o mês escolhido vai junto. */
export const TELAS_COM_MES = ["/painel", "/lancamentos", "/contas", "/cartoes", "/planejamento"] as const;

/** A tela mostra um mês? (Início, Lançamentos, Contas do mês, Cartões, Planejamento e as sub-abas delas) */
export function telaComMes(caminho: string): boolean {
  return TELAS_COM_MES.some((t) => caminho === t || caminho.startsWith(`${t}/`));
}

/** O link leva o mês junto quando vai para uma tela que mostra um mês. */
export function comMes(href: string, mes: string | null): string {
  return mes && telaComMes(href) ? `${href}?mes=${mes}` : href;
}
