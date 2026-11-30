import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Metas" };

export default function PaginaMetas() {
  return (
    <EmConstrucao
      titulo="Metas"
      descricao="Reserva de emergência e objetivos: saldo, progresso, aporte mensal necessário e previsão de conclusão."
    />
  );
}
