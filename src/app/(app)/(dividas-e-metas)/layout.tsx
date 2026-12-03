import type { ReactNode } from "react";
import { SubAbas } from "@/components/sub-abas";

const ABAS = [
  { href: "/dividas", rotulo: "Dívidas" },
  { href: "/metas", rotulo: "Metas e reservas" },
] as const;

/** Dívidas e metas: um item só no menu, com as duas telas como sub-abas (os endereços continuam /dividas e /metas). */
export default function LayoutDividasEMetas({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Dívidas e metas</h1>
      <SubAbas abas={ABAS} rotulo="Dívidas e metas" />
      {children}
    </div>
  );
}
