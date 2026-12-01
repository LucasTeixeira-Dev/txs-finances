import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Avatar, Card, Carregando, Etiqueta } from "@/components/ui";
import { trocarCarteira } from "@/lib/acoes-carteira";
import { getCarteiras, getCasa, getPerfil } from "@/lib/dados";
import { FormularioNome, FormularioSenha } from "./formularios";

export const metadata: Metadata = { title: "Perfil" };

export default function PaginaPerfil() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Perfil</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  const [perfil, ativa, carteiras] = await Promise.all([getPerfil(), getCasa(), getCarteiras()]);

  return (
    <>
      <Card titulo="Seus dados">
        <div className="mb-4 flex items-center gap-4">
          <Avatar nome={perfil.nome} cor={ativa.cor} tamanho="lg" />
          <div className="flex min-w-0 flex-col text-sm">
            <span className="truncate text-base font-semibold">{perfil.nome}</span>
            <span className="truncate text-zinc-500">{perfil.email}</span>
          </div>
        </div>
        <FormularioNome nome={perfil.nome} />
        <p className="mt-3 text-xs text-zinc-500">
          O e-mail é o seu login e não muda por aqui. O avatar usa as suas iniciais na sua cor de cada carteira.
        </p>
      </Card>

      <Card titulo={`Suas carteiras (${carteiras.length})`}>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {carteiras.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span className="flex flex-wrap items-center gap-2">
                <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: c.cor }} />
                {c.nome}
                <Etiqueta>{c.papel === "admin" ? "Admin" : "Membro"}</Etiqueta>
                {c.id === ativa.id && <Etiqueta>Ativa</Etiqueta>}
              </span>
              {c.id !== ativa.id && (
                <form action={trocarCarteira}>
                  <input type="hidden" name="carteira" value={c.id} />
                  <button type="submit" className="text-emerald-700 hover:underline dark:text-emerald-400">Abrir</button>
                </form>
              )}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/carteira/nova" className="text-emerald-700 underline dark:text-emerald-400">+ Criar outra carteira</Link>
        </p>
      </Card>

      <Card titulo="Trocar senha">
        <FormularioSenha />
      </Card>
    </>
  );
}
