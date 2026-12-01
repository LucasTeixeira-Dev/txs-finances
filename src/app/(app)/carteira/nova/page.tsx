import type { Metadata } from "next";
import { FormularioCarteira } from "@/components/formulario-carteira";
import { Card } from "@/components/ui";

export const metadata: Metadata = { title: "Nova carteira" };

/** A sessão já é exigida pelo layout da área logada; o formulário valida de novo na Server Action. */
export default function PaginaNovaCarteira() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold">Nova carteira</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Cada carteira é um pote separado, com contas, cartões, categorias e lançamentos próprios. Use para a empresa,
          os investimentos ou qualquer dinheiro que não deve se misturar com o da casa. Você vira admin e pode convidar outras pessoas.
        </p>
      </div>
      <Card>
        <FormularioCarteira botao="Criar e abrir a carteira" />
      </Card>
    </div>
  );
}
