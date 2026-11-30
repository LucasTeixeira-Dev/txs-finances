import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Lançamentos" };

export default function PaginaLancamentos() {
  return (
    <EmConstrucao
      titulo="Lançamentos"
      descricao="Lista de todas as movimentações com filtros, e lançamento rápido de receita, despesa, transferência e pagamentos."
    />
  );
}
