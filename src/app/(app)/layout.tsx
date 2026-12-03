import Link from "next/link";
import { Suspense } from "react";
import { sair } from "@/app/login/actions";
import { Avatar } from "@/components/ui";
import { getCarteiras, getCasa, getFotos, getPerfil } from "@/lib/dados";
import { MenuConta } from "./menu-conta";
import { Navegacao } from "./navegacao";
import { SeletorCarteira } from "./seletor-carteira";
import { SinoAvisos } from "./sino-avisos";
import { TempoReal } from "./tempo-real";

/**
 * Casca da área logada. O menu é estático (carrega na hora);
 * o que depende da sessão fica dentro de <Suspense>.
 */
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="relative border-b border-zinc-200 bg-white p-3 md:w-56 md:shrink-0 md:border-r md:border-b-0 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-3 flex items-center justify-between gap-2 pl-3 pr-12 md:pr-3">
          <p className="text-lg font-bold">TxS Finances</p>
          <Suspense fallback={null}>
            <SinoAvisos />
          </Suspense>
        </div>
        <Navegacao />
        <Suspense fallback={null}>
          <Sessao />
        </Suspense>
      </aside>
      <main className="flex-1 p-4 md:p-8">{children}</main>
    </div>
  );
}

async function Sessao() {
  const [perfil, casa, carteiras] = await Promise.all([getPerfil(), getCasa(), getCarteiras()]);
  const fotos = await getFotos([perfil.avatar_path]);
  const avatar = <Avatar nome={perfil.nome} cor={casa.cor} foto={perfil.avatar_path ? fotos[perfil.avatar_path] : null} tamanho="sm" />;
  return (
    <MenuConta botao={avatar}>
      <Link href="/perfil" className="flex items-center gap-2 rounded-lg hover:opacity-80" title="Ver meu perfil">
        {avatar}
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">{perfil.nome}</span>
          <span className="truncate">{perfil.email}</span>
        </span>
      </Link>
      <SeletorCarteira carteiras={carteiras.map((c) => ({ id: c.id, nome: c.nome }))} ativa={casa.id} />
      <Link href="/como-usar" className="text-emerald-700 hover:underline dark:text-emerald-400">? Ajuda: como usar</Link>
      <form action={sair}>
        <button type="submit" className="text-emerald-700 hover:underline dark:text-emerald-400">Sair</button>
      </form>
      <TempoReal casaId={casa.id} />
    </MenuConta>
  );
}
