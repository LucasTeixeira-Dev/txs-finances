import { SubAbas } from "@/components/sub-abas";

const ABAS = [
  { href: "/contas", rotulo: "A receber" },
  { href: "/contas/pagar", rotulo: "A pagar" },
] as const;

/** Contas do mês: o que entra (A receber) e o que sai (A pagar), cada uma fixa, variável ou avulsa. */
export default function LayoutContas({ children }: LayoutProps<"/contas">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Contas do mês</h1>
      <SubAbas abas={ABAS} rotulo="Contas do mês" />
      {children}
    </div>
  );
}
