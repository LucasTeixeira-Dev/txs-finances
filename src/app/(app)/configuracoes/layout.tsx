import { SubAbas } from "./sub-abas";

/** Casca das Configurações: título e sub-abas (Membros · Contas · Cartões · Categorias). */
export default function LayoutConfiguracoes({ children }: LayoutProps<"/configuracoes">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Configurações</h1>
      <SubAbas />
      {children}
    </div>
  );
}
