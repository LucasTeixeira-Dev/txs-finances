import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Cartões" };

export default function PaginaCartoes() {
  return (
    <EmConstrucao
      titulo="Cartões"
      descricao="Faturas por mês, compras parceladas com x/N na cor de quem usou, e limite disponível."
    />
  );
}
