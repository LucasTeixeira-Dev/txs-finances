import type { Metadata } from "next";
import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { VisaoContas } from "../visao";

export const metadata: Metadata = { title: "A pagar" };

export default function PaginaAPagar({ searchParams }: PageProps<"/contas/pagar">) {
  return (
    <Suspense fallback={<Carregando />}>
      <VisaoContas tipo="despesa" caminho="/contas/pagar" searchParams={searchParams} />
    </Suspense>
  );
}
