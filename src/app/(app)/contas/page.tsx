import type { Metadata } from "next";
import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { VisaoContas } from "./visao";

export const metadata: Metadata = { title: "Contas fixas" };

export default function PaginaContasFixas({ searchParams }: PageProps<"/contas">) {
  return (
    <Suspense fallback={<Carregando />}>
      <VisaoContas natureza="fixa" caminho="/contas" searchParams={searchParams} />
    </Suspense>
  );
}
