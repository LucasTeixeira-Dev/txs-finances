import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Entrada mensal" };

export default function PaginaEntradaMensal() {
  return (
    <EmConstrucao
      titulo="Entrada mensal"
      descricao="Quanto o casal ganhou no mês: rendas fixas (se repetem, botão Receber), variáveis e avulsas (lançadas à mão)."
    />
  );
}
