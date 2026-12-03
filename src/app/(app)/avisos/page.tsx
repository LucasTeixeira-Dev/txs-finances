import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ListaAvisos } from "@/components/avisos";
import { Card, Carregando } from "@/components/ui";
import { DIAS_ANTES, DIAS_ATRASO, type Aviso } from "@/lib/avisos";
import { getAvisos, getCasa } from "@/lib/dados";
import { hojeISO } from "@/lib/format";

export const metadata: Metadata = { title: "Avisos" };

export default function PaginaAvisos() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Avisos de vencimento</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </div>
  );
}

async function Conteudo() {
  await connection(); // "hoje" vale na hora da requisição
  const casa = await getCasa();
  const avisos = await getAvisos(casa.id, hojeISO());
  const grupos: [string, Aviso[]][] = [
    ["Atrasados", avisos.filter((a) => a.dias < 0)],
    ["Vencem hoje", avisos.filter((a) => a.dias === 0)],
    ["Vencem amanhã", avisos.filter((a) => a.dias === 1)],
    [`Próximos ${DIAS_ANTES} dias`, avisos.filter((a) => a.dias > 1)],
  ];

  return (
    <>
      {avisos.length === 0 ? (
        <Card><p className="text-sm text-zinc-500">Nada vencendo nos próximos {DIAS_ANTES} dias. Tudo em dia!</p></Card>
      ) : (
        grupos.filter(([, lista]) => lista.length > 0).map(([titulo, lista]) => (
          <Card key={titulo} titulo={`${titulo} (${lista.length})`}>
            <ListaAvisos avisos={lista} />
          </Card>
        ))
      )}
      <p className="text-xs text-zinc-500">
        Contas a pagar (fixas, variáveis e avulsas) ainda não pagas, faturas com valor em aberto e dívidas com dia de vencimento sem pagamento
        no mês. Avisa a partir de {DIAS_ANTES} dias antes e continua avisando o que venceu há até {DIAS_ATRASO} dias.
        Pagou, o aviso some sozinho. Toque num aviso para ir à tela onde se paga.
      </p>
    </>
  );
}
