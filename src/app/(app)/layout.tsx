import { Suspense } from "react";
import { sair } from "@/app/login/actions";
import { getCasa, getUsuario } from "@/lib/dados";
import { Navegacao } from "./navegacao";
import { TempoReal } from "./tempo-real";

/**
 * Casca da área logada. O menu é estático (carrega na hora);
 * o que depende da sessão fica dentro de <Suspense>.
 */
export default function LayoutApp({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="border-b border-zinc-200 bg-white p-3 md:w-56 md:shrink-0 md:border-r md:border-b-0 dark:border-zinc-800 dark:bg-zinc-900">
        <p className="mb-3 px-3 text-lg font-bold">TxS Finances</p>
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
  const [usuario, casa] = await Promise.all([getUsuario(), getCasa()]);
  return (
    <div className="mt-4 border-t border-zinc-200 px-3 pt-4 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
      <p className="flex items-center gap-2 font-medium text-zinc-800 dark:text-zinc-200">
        <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: casa.cor }} />
        {casa.nome}
      </p>
      <p className="truncate" title={usuario.email ?? undefined}>{usuario.email}</p>
      <form action={sair} className="mt-2">
        <button type="submit" className="text-emerald-700 hover:underline dark:text-emerald-400">Sair</button>
      </form>
      <TempoReal casaId={casa.id} />
    </div>
  );
}
