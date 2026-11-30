import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando, Mensagem } from "@/components/ui";
import { getCasa, getMembros } from "@/lib/dados";
import { FormularioMembro } from "./formulario-membro";

export const metadata: Metadata = { title: "Configurações" };

export default function PaginaConfiguracoes({ searchParams }: PageProps<"/configuracoes">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Configurações</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/configuracoes">["searchParams"] }) {
  const { bemvindo } = await searchParams;
  const casa = await getCasa();
  const membros = await getMembros(casa.id);
  const ehAdmin = casa.papel === "admin";

  return (
    <>
      {bemvindo && (
        <Mensagem tipo="ok">Casa criada! Agora adicione a outra pessoa abaixo. Ela precisa criar a conta antes.</Mensagem>
      )}

      <Card titulo={`Membros · ${casa.nome}`}>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {membros.map((m) => (
            <li key={m.usuario_id} className="flex items-center justify-between py-2 text-sm">
              <span className="flex items-center gap-2">
                <span aria-hidden className="size-4 rounded-full" style={{ backgroundColor: m.cor }} />
                {m.nome}
              </span>
              <span className="text-zinc-500">{m.papel === "admin" ? "Admin" : "Membro"}</span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">A cor de cada pessoa é fixa e aparece nas compras de cartão.</p>
      </Card>

      {ehAdmin && (
        <Card titulo="Adicionar membro">
          <FormularioMembro coresUsadas={membros.map((m) => m.cor)} />
        </Card>
      )}

      <Card titulo="Próximos cadastros">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Contas bancárias, cartões, categorias, contas fixas, dívidas e metas entram nas próximas etapas do desenvolvimento.
        </p>
      </Card>
    </>
  );
}
