import { FormularioValor } from "@/components/formularios";
import { Expansivel } from "@/components/ui";
import { definirPlanejado } from "@/lib/acoes-orcamento";
import type { LinhaOrcamento } from "@/lib/dados";
import { brl, num, valorParaCampo } from "@/lib/format";

export type AlvoOrcamento = "categoria" | "divida" | "meta" | "livre";

/** Bloco do orçamento (C16) → alvo gravado em orcamento_itens. */
export const ALVO_DO_BLOCO: Record<LinhaOrcamento["bloco"], AlvoOrcamento> = {
  receitas: "categoria",
  consumo: "categoria",
  dividas: "divida",
  metas: "meta",
  livre: "livre",
};

const ORIGEM_PADRAO: Partial<Record<LinhaOrcamento["bloco"], string>> = {
  receitas: "rendas fixas e avulsas a receber + variáveis e entradas já recebidas",
  consumo: "contas fixas e avulsas da categoria ou o disponível da caixinha",
  dividas: "parcela combinada",
};

/** "Planejado" editável de uma linha do orçamento (RF18j / RF21). Vazio volta ao padrão do bloco. */
export function EditarPlanejado({ o, competencia }: { o: LinhaOrcamento; competencia: string }) {
  const padrao = num(o.planejado_padrao);
  return (
    <Expansivel rotulo="Ajustar planejado">
      <FormularioValor
        acao={definirPlanejado.bind(null, ALVO_DO_BLOCO[o.bloco], o.ref_id, competencia)}
        rotulo="Planejado deste mês (R$)"
        valorAtual={valorParaCampo(o.planejado_informado)}
        dica={padrao !== null
          ? `Deixe vazio para usar o valor automático (${brl(padrao)}, ${ORIGEM_PADRAO[o.bloco] ?? "calculado"}).`
          : "Deixe vazio para não planejar nada."}
      />
    </Expansivel>
  );
}
