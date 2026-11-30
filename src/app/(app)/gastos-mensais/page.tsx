import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Gastos mensais" };

export default function PaginaGastosMensais() {
  return (
    <EmConstrucao
      titulo="Gastos mensais"
      descricao="O que saiu no mês, no formato da planilha: despesas da casa por categoria (Planejado · Pago · Cartão · Total), cartões, dívidas, reservas e dinheiro livre."
    />
  );
}
