import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { FormularioCarteira } from "@/components/formulario-carteira";
import { Card, Carregando } from "@/components/ui";
import { getCasaOuNull, getPerfil } from "@/lib/dados";

export const metadata: Metadata = { title: "Cadastro inicial" };

export default function PaginaOnboarding() {
  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <h1 className="mb-1 text-2xl font-bold">Bem-vindo à TxS Finances</h1>
        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
          Primeiro passo: criar a sua carteira (ex.: a casa). Depois você adiciona quem divide com você em Configurações.
        </p>
        <Suspense fallback={<Carregando />}>
          <Conteudo />
        </Suspense>
      </div>
    </main>
  );
}

async function Conteudo() {
  const [perfil, casa] = await Promise.all([getPerfil(), getCasaOuNull()]);
  if (casa) redirect("/painel");

  return (
    <div className="flex flex-col gap-4">
      <Card titulo="Criar a carteira">
        <FormularioCarteira seuNome={perfil.nome} />
      </Card>
      <Card titulo="Foi convidado?">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Se a outra pessoa já criou a carteira, peça para ela adicionar o seu e-mail ({perfil.email}) em
          <strong> Configurações › Membros</strong>. Depois é só recarregar esta página.
        </p>
      </Card>
    </div>
  );
}
