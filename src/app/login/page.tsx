import type { Metadata } from "next";
import { Card } from "@/components/ui";
import { FormularioLogin } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

export default function PaginaLogin() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-bold">TxS Finances</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">Cada carteira num pote só: a casa, a empresa, os investimentos.</p>
        <Card>
          <FormularioLogin />
        </Card>
      </div>
    </main>
  );
}
