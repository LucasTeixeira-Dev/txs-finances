import { SubAbas } from "@/components/sub-abas";

const ABAS = [
  { href: "/contas", rotulo: "Contas fixas" },
  { href: "/contas/mensais", rotulo: "Contas mensais" },
] as const;

/** Aba Contas: Contas fixas (valor fixo) e Contas mensais (lembrete sem valor). */
export default function LayoutContas({ children }: LayoutProps<"/contas">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Contas</h1>
      <SubAbas abas={ABAS} rotulo="Tipos de conta" />
      {children}
    </div>
  );
}
