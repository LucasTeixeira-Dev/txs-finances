import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ListaAvisos } from "@/components/avisos";
import { Card, Carregando } from "@/components/ui";
import { DIAS_ANTES, DIAS_ATRASO, type Aviso } from "@/lib/avisos";
import { opcoesConta } from "@/lib/cadastros";
import { getAvisos, getCasa, getContas } from "@/lib/dados";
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
  const hoje = hojeISO();
  const [avisos, contas] = await Promise.all([getAvisos(casa.id, hoje), getContas(casa.id)]);
  const acoes = { hoje, contas: opcoesConta(contas) };
  // Venceu ou vence hoje e dá para confirmar (conta a pagar ou parcela de dívida): vai para o topo
  const paraConfirmar = avisos.filter((a) => a.confirmacao && a.dias <= 0);
  const resto = avisos.filter((a) => !paraConfirmar.includes(a));
  const grupos: [string, Aviso[]][] = [
    ["Para confirmar", paraConfirmar],
    ["Atrasados", resto.filter((a) => a.dias < 0)],
    ["Vencem hoje", resto.filter((a) => a.dias === 0)],
    ["Vencem amanhã", resto.filter((a) => a.dias === 1)],
    [`Próximos ${DIAS_ANTES} dias`, resto.filter((a) => a.dias > 1)],
  ];

  return (
    <>
      {avisos.length === 0 ? (
        <Card><p className="text-sm text-zinc-500">Nada vencendo nos próximos {DIAS_ANTES} dias. Tudo em dia!</p></Card>
      ) : (
        grupos.filter(([, lista]) => lista.length > 0).map(([titulo, lista]) => (
          <Card key={titulo} titulo={`${titulo} (${lista.length})`}>
            <ListaAvisos avisos={lista} acoes={acoes} />
          </Card>
        ))
      )}
      <p className="text-xs text-zinc-500">
        Contas a pagar (fixas, variáveis e avulsas) ainda não pagas, faturas com valor em aberto e dívidas com dia de vencimento sem pagamento
        no mês. Avisa a partir de {DIAS_ANTES} dias antes e continua avisando o que venceu há até {DIAS_ATRASO} dias.
        Contas e parcelas de dívida têm <strong>Confirmar pagamento</strong> (com a data de hoje; se já venceu, você escolhe a data)
        e <strong>Não confirmar</strong>: &ldquo;Não foi cobrada este mês&rdquo; ou &ldquo;Lembrar amanhã&rdquo;.
        Pagou, o aviso some sozinho. Toque no nome para ir à tela onde se paga.
      </p>
    </>
  );
}
