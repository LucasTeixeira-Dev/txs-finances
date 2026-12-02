import { SubAbas } from "@/components/sub-abas";

const ABAS = [
  { href: "/configuracoes", rotulo: "Membros" },
  { href: "/configuracoes/contas", rotulo: "Contas" },
  { href: "/configuracoes/cartoes", rotulo: "Cartões" },
  { href: "/configuracoes/categorias", rotulo: "Categorias" },
  { href: "/configuracoes/historico", rotulo: "Histórico" },
] as const;

/** Casca das Configurações: título e sub-abas (Membros · Contas · Cartões · Categorias · Histórico). */
export default function LayoutConfiguracoes({ children }: LayoutProps<"/configuracoes">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Configurações</h1>
      <SubAbas abas={ABAS} rotulo="Seções de configurações" />
      {children}
    </div>
  );
}
