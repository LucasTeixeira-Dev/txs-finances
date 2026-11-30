import type { Metadata } from "next";
import { EmConstrucao } from "../em-construcao";

export const metadata: Metadata = { title: "Contas" };

export default function PaginaContas() {
  return (
    <EmConstrucao
      titulo="Contas"
      descricao="Contas fixas (valor fixo, se repetem) e Contas mensais (variáveis, lembrete sem valor), com o botão Pagar."
    />
  );
}
