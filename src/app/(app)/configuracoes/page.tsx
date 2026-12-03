import type { Metadata } from "next";
import { Suspense } from "react";
import { BotaoAcao, BotaoExcluir } from "@/components/formularios";
import { Avatar, Card, Carregando, Etiqueta } from "@/components/ui";
import { definirPapel, removerMembro } from "@/lib/acoes-carteira";
import { getCasa, getFotos, getMembros, getPeriodoDados, getUsuario } from "@/lib/dados";
import { FILTROS, MAX_MESES } from "@/lib/exportacao";
import { blocosDeMeses, mesAtual, mesParam, nomeMes } from "@/lib/format";
import { ExcluirCarteira, type Download } from "./excluir-carteira";
import { FormularioMembro } from "./formulario-membro";
import { JanelaCadastro } from "@/components/janela";

export const metadata: Metadata = { title: "Configurações" };

export default function PaginaConfiguracoes() {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const [casa, usuario] = await Promise.all([getCasa(), getUsuario()]);
  const membros = await getMembros(casa.id);
  const fotos = await getFotos(membros.map((m) => m.avatar_path));
  const ehAdmin = casa.papel === "admin";
  const admins = membros.filter((m) => m.papel === "admin").length;
  const downloads = ehAdmin ? await downloadsCompletos(casa.id) : [];

  return (
    <>
      {ehAdmin && (
        <JanelaCadastro rotulo="Adicionar membro" descricao="A pessoa precisa criar a conta no app antes de ser adicionada.">
          <FormularioMembro coresUsadas={membros.map((m) => m.cor)} />
        </JanelaCadastro>
      )}

      <Card titulo={`Membros · ${casa.nome}`}>
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {membros.map((m) => {
            const eu = m.usuario_id === usuario.id;
            const unicoAdmin = m.papel === "admin" && admins === 1;
            return (
              <li key={m.usuario_id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-center gap-3">
                  <Avatar nome={m.nome} cor={m.cor} foto={m.avatar_path ? fotos[m.avatar_path] : null} />
                  <span className="flex flex-col">
                    <span className="font-medium">{m.nome}{eu && <span className="font-normal text-zinc-500"> (você)</span>}</span>
                    <span><Etiqueta>{m.papel === "admin" ? "Admin" : "Membro"}</Etiqueta></span>
                  </span>
                </span>
                {ehAdmin && (
                  <span className="flex flex-wrap gap-2">
                    {m.papel === "membro" ? (
                      <BotaoAcao acao={definirPapel.bind(null, m.usuario_id, "admin")} rotulo="Tornar admin" />
                    ) : (
                      !unicoAdmin && <BotaoAcao acao={definirPapel.bind(null, m.usuario_id, "membro")} rotulo="Tornar membro" />
                    )}
                    {!unicoAdmin && (
                      <BotaoExcluir acao={removerMembro.bind(null, m.usuario_id)} rotulo={eu ? "Sair da carteira" : "Remover"}
                        confirmacao={eu ? `Sair da carteira ${casa.nome}? Você deixa de ver os dados dela.` : `Remover ${m.nome} da carteira ${casa.nome}?`} />
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">
          A cor de cada pessoa é fixa e aparece nas compras de cartão. Admins adicionam e removem pessoas e mudam papéis;
          a carteira sempre tem pelo menos um admin. Cada um muda o próprio nome no Perfil.
        </p>
      </Card>

      {ehAdmin && (
        <Card titulo="Excluir carteira">
          <ExcluirCarteira nome={casa.nome} downloads={downloads} />
        </Card>
      )}
    </>
  );
}

/** Links da exportação completa (xlsx, todas as seções), em blocos de até 24 meses. */
async function downloadsCompletos(casaId: string): Promise<Download[]> {
  const periodo = await getPeriodoDados(casaId, mesAtual());
  return blocosDeMeses(periodo.de, periodo.ate, MAX_MESES).map((b) => {
    const params = new URLSearchParams({ de: mesParam(b.de), ate: mesParam(b.ate), formato: "xlsx" });
    FILTROS.forEach((f) => params.append("f", f.id));
    return { rotulo: b.de === b.ate ? nomeMes(b.de) : `${nomeMes(b.de)} a ${nomeMes(b.ate)}`, href: `/configuracoes/exportar/arquivo?${params}` };
  });
}
