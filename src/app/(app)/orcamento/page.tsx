import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Orçamento" };

export default function PaginaOrcamento() {
  return (
    <EmConstrucao
      titulo="Orçamento"
      descricao="Planejado × realizado de receitas, consumo, dívidas, metas e dinheiro livre."
    />
  );
}
