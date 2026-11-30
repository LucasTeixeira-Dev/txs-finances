import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Exportar" };

export default function PaginaExportar() {
  return (
    <EmConstrucao
      titulo="Exportar"
      descricao="Escolha o período, o formato (xlsx ou pdf) e o que trazer: resumo, entradas, saídas, cartões, dívidas, investimentos, dinheiro livre e orçamento."
    />
  );
}
