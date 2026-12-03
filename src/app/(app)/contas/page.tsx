import type { Metadata } from "next";
import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { VisaoContas } from "./visao";

export const metadata: Metadata = { title: "A receber" };

export default function PaginaAReceber({ searchParams }: PageProps<"/contas">) {
  return (
    <Suspense fallback={<Carregando />}>
      <VisaoContas tipo="receita" caminho="/contas" searchParams={searchParams} />
    </Suspense>
  );
}
