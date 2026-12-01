import type { Metadata } from "next";
import { Suspense } from "react";
import { Carregando } from "@/components/ui";
import { VisaoContas } from "../visao";

export const metadata: Metadata = { title: "Contas mensais" };

export default function PaginaContasMensais({ searchParams }: PageProps<"/contas/mensais">) {
  return (
    <Suspense fallback={<Carregando />}>
      <VisaoContas natureza="variavel" caminho="/contas/mensais" searchParams={searchParams} />
    </Suspense>
  );
}
