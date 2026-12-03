import { SubAbas } from "@/components/sub-abas";

const ABAS = [
  { href: "/planejamento", rotulo: "Plano do mês" },
  { href: "/planejamento/caixinhas", rotulo: "Caixinhas" },
] as const;

/** Planejamento: planejado × gasto do mês (antigos Orçamento e Gastos mensais) e as caixinhas (antigos Previstos). */
export default function LayoutPlanejamento({ children }: LayoutProps<"/planejamento">) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Planejamento</h1>
      <SubAbas abas={ABAS} rotulo="Partes do planejamento" />
      {children}
    </div>
  );
}
