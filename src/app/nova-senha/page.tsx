import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando } from "@/components/ui";
import { getUsuario } from "@/lib/dados";
import { FormularioNovaSenha } from "./formulario";

export const metadata: Metadata = { title: "Nova senha" };

/** Destino do link de "Esqueci minha senha": a sessão já foi aberta pelo /auth/confirm. */
export default function PaginaNovaSenha() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <h1 className="mb-1 text-2xl font-bold">Criar senha nova</h1>
        <Suspense fallback={<Carregando />}>
          <Conteudo />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo() {
  const usuario = await getUsuario(); // sem sessão (link expirado ou outro navegador) → /login
  return (
    <>
      <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">Conta: {usuario.email}</p>
      <Card>
        <FormularioNovaSenha />
      </Card>
    </>
  );
}
