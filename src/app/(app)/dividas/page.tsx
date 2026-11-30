import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Dívidas" };

export default function PaginaDividas() {
  return (
    <EmConstrucao
      titulo="Dívidas"
      descricao="Saldo, % quitado, prazo com e sem juros e alerta quando a parcela não cobre os juros."
    />
  );
}
