import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando, Etiqueta, BlocoGrupo } from "@/components/ui";
import { getCasa, getContas, getMembros, getUsuario, type Conta, type Membro } from "@/lib/dados";
import { brl, dataBR, hojeISO } from "@/lib/format";
import { agruparPorTitular, TIPOS_CONTA } from "@/lib/cadastros";
import { AcoesRegistro } from "../acoes-registro";
import { gerenciarConta } from "./actions";
import { FormularioConta } from "./formulario";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Contas · Configurações" };

export default function PaginaContas() {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const casa = await getCasa();
  const [usuario, contas, membros] = await Promise.all([getUsuario(), getContas(casa.id), getMembros(casa.id)]);
  const hoje = hojeISO();
  const ativas = contas.filter((c) => c.ativa);
  const inativas = contas.filter((c) => !c.ativa);

  return (
    <>
      <JanelaCadastro rotulo="Nova conta">
        <FormularioConta membros={membros} hoje={hoje} />
      </JanelaCadastro>

      <Card titulo={`Contas (${ativas.length})`}>
        {ativas.length === 0 ? (
          <p className="text-sm text-zinc-500">Nenhuma conta cadastrada ainda.</p>
        ) : (
          <PorTitular contas={ativas} membros={membros} usuarioId={usuario.id} hoje={hoje} />
        )}
      </Card>

      {inativas.length > 0 && (
        <Card titulo={`Inativas (${inativas.length})`}>
          <PorTitular contas={inativas} membros={membros} usuarioId={usuario.id} hoje={hoje} />
        </Card>
      )}
    </>
  );
}

/** Uma lista por titular; dentro do grupo basta o nome, porque o título já diz de quem é. */
function PorTitular({ contas, membros, usuarioId, hoje }: { contas: Conta[]; membros: Membro[]; usuarioId: string; hoje: string }) {
  return (
    <div className="flex flex-col gap-5">
      {agruparPorTitular(contas, membros, usuarioId).map((g) => (
        <BlocoGrupo key={g.chave} titulo={`${g.titulo} · ${g.itens.length}`} cor={g.cor}>
          <Lista contas={g.itens} membros={membros} hoje={hoje} />
        </BlocoGrupo>
      ))}
    </div>
  );
}

function Lista({ contas, membros, hoje }: { contas: Conta[]; membros: Membro[]; hoje: string }) {
  const rotuloTipo = new Map(TIPOS_CONTA.map((t) => [t.valor, t.rotulo]));
  return (
    <ul className="divide-y divide-zinc-300 dark:divide-zinc-700">
      {contas.map((c) => (
        <li key={c.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-1 text-sm">
            <span className="flex flex-wrap items-center gap-2 font-medium">
              {c.nome}
              {!c.ativa && <Etiqueta>Inativa</Etiqueta>}
            </span>
            <span className="text-zinc-500">
              {rotuloTipo.get(c.tipo)}
              {c.instituicao && ` · ${c.instituicao}`}
            </span>
            {c.tipo === "livre" ? (
              <span className="text-zinc-500">Saldo não controlado (conta livre)</span>
            ) : (
              <span>
                Saldo atual: <strong className="tabular-nums">{brl(c.saldo)}</strong>
                <span className="text-zinc-500"> · inicial {brl(c.saldo_inicial)} em {dataBR(c.data_saldo_inicial)}</span>
              </span>
            )}
          </div>
          <div className="sm:w-80">
            <AcoesRegistro
              nome={c.nome}
              ativo={c.ativa}
              gerenciar={gerenciarConta.bind(null, c.id)}
              edicao={<FormularioConta conta={c} membros={membros} hoje={hoje} />}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
