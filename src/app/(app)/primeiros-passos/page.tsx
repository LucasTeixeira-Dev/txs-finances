import { connection } from "next/server";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { JanelaCadastro } from "@/components/janela";
import { carregarContexto } from "@/components/linha-recorrencia";
import { FormularioRecorrencia } from "@/components/recorrencias";
import { Card, Carregando, Mensagem } from "@/components/ui";
import { opcoesConta } from "@/lib/cadastros";
import {
  getCartoes, getCategorias, getContas, getDividas, getMembros, getMetas, getPrimeirosPassos, getRecorrenciasMes,
  getCasa, type Casa,
} from "@/lib/dados";
import { hojeISO, mesAtual, mesParam } from "@/lib/format";
import { PASSOS, passoDe, passoFeito, progresso, type ChavePasso } from "@/lib/primeiros-passos";
import { FormularioCartao } from "../configuracoes/cartoes/formulario";
import { FormularioCategoria } from "../configuracoes/categorias/formulario";
import { FormularioConta } from "../configuracoes/contas/formulario";
import { FormularioMembro } from "../configuracoes/formulario-membro";
import { FormularioDivida } from "../dividas/formulario";
import { FormularioMeta } from "../metas/formulario";
import { ocultarPrimeirosPassos } from "./actions";

export const metadata: Metadata = { title: "Primeiros passos" };

const BOTAO = "inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors";
const PRIMARIO = `${BOTAO} bg-emerald-700 text-white hover:bg-emerald-800`;
const SECUNDARIO = `${BOTAO} border border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800`;

export default function PaginaPrimeirosPassos({ searchParams }: PageProps<"/primeiros-passos">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Primeiros passos</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/primeiros-passos">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  const params = await searchParams;
  const casa = await getCasa();
  const { ocultosEm, contagens } = await getPrimeirosPassos(casa.id);
  const n = passoDe(params.passo, contagens);
  const passo = PASSOS[n - 1];
  const { feitos, total } = progresso(contagens);
  const feito = passoFeito(passo.chave, contagens);

  return (
    <>
      {params.bemvindo && (
        <Mensagem tipo="ok">
          Carteira criada! Agora, o cadastro em {total} passos. Pule o que não se aplica: dá para voltar aqui quando quiser.
        </Mensagem>
      )}

      <nav aria-label="Passos do cadastro" className="flex flex-col gap-2">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{feitos} de {total} passos feitos</p>
        <ol className="grid grid-cols-4 gap-2 sm:grid-cols-8">
          {PASSOS.map((p, i) => {
            const ok = passoFeito(p.chave, contagens);
            const atual = i + 1 === n;
            return (
              <li key={p.chave}>
                <Link href={`/primeiros-passos?passo=${i + 1}`} aria-current={atual ? "step" : undefined}
                  className={`flex h-full flex-col items-center gap-1 rounded-lg border px-1 py-2 text-center text-xs ${atual
                    ? "border-emerald-700 bg-emerald-50 font-semibold text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100"
                    : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800"}`}>
                  <span aria-hidden className={`flex size-6 items-center justify-center rounded-full text-xs ${ok
                    ? "bg-emerald-700 text-white" : "border border-zinc-300 dark:border-zinc-600"}`}>
                    {ok ? "✓" : i + 1}
                  </span>
                  <span className="leading-tight">{p.titulo}</span>
                  <span className="sr-only">{ok ? "(feito)" : "(pendente)"}</span>
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>

      <Card titulo={`Passo ${n} de ${total} · ${passo.titulo}${feito ? " · feito" : ""}`}>
        <ConteudoPasso chave={passo.chave} casa={casa} />

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          {n > 1 ? <Link href={`/primeiros-passos?passo=${n - 1}`} className={SECUNDARIO}>← Voltar</Link> : <span />}
          {n < total ? (
            <Link href={`/primeiros-passos?passo=${n + 1}`} className={feito ? PRIMARIO : SECUNDARIO}>
              {feito ? "Próximo →" : "Pular este passo →"}
            </Link>
          ) : (
            <Link href="/painel" className={PRIMARIO}>Concluir e ir para o Início</Link>
          )}
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-600 dark:text-zinc-400">
        {ocultosEm ? (
          <>
            <span>O card de primeiros passos está escondido no Início.</span>
            <form action={ocultarPrimeirosPassos.bind(null, false)}>
              <button type="submit" className="text-emerald-700 underline dark:text-emerald-400">Mostrar de novo no Início</button>
            </form>
          </>
        ) : (
          <>
            <span>Já cadastrou o que precisava?</span>
            <form action={ocultarPrimeirosPassos.bind(null, true)}>
              <button type="submit" className="text-emerald-700 underline dark:text-emerald-400">Não mostrar mais no Início</button>
            </form>
          </>
        )}
      </div>
    </>
  );
}

/** Explicação, o que já foi cadastrado e o botão de cadastro (o mesmo formulário da tela completa). */
async function ConteudoPasso({ chave, casa }: { chave: ChavePasso; casa: Casa }) {
  const hoje = hojeISO();
  const mes = mesAtual();

  switch (chave) {
    case "membros": {
      const membros = await getMembros(casa.id);
      return (
        <Passo
          texto={<Explica oQue="Quem divide as contas com você. A pessoa precisa criar a conta no app antes; depois é só informar o e-mail dela e escolher a cor." serve="Os dois veem e lançam no mesmo pote, e a cor mostra quem usou cada compra do cartão." aparece="Configurações › Membros. Usa sozinho? Pule este passo." />}
          itens={membros.map((m) => ({ nome: m.nome, cor: m.cor }))}
          href="/configuracoes"
        >
          {casa.papel === "admin" ? (
            <JanelaCadastro rotulo="Adicionar membro" descricao="A pessoa precisa criar a conta no app antes de ser adicionada.">
              <FormularioMembro coresUsadas={membros.map((m) => m.cor)} />
            </JanelaCadastro>
          ) : (
            <p className="text-sm text-zinc-500">Só o admin da carteira adiciona membros.</p>
          )}
        </Passo>
      );
    }
    case "contas": {
      const [contas, membros] = await Promise.all([getContas(casa.id), getMembros(casa.id)]);
      return (
        <Passo
          texto={<Explica oQue="Onde o dinheiro fica: conta corrente, poupança, carteira (dinheiro vivo) e investimentos, cada uma com o saldo de hoje." serve="Calcular o saldo de cada conta e o Disponível para gastar. A conta livre é o dinheiro pessoal de cada um: o app não acompanha o que se gasta dentro dela." aparece="Início, Lançamentos e Configurações › Contas, separadas por pessoa." />}
          itens={contas.filter((c) => c.ativa).map((c) => ({ nome: c.rotulo }))}
          href="/configuracoes/contas"
        >
          <JanelaCadastro rotulo="Nova conta">
            <FormularioConta membros={membros} hoje={hoje} />
          </JanelaCadastro>
        </Passo>
      );
    }
    case "cartoes": {
      const [cartoes, contas, membros] = await Promise.all([getCartoes(casa.id), getContas(casa.id), getMembros(casa.id)]);
      return (
        <Passo
          texto={<Explica oQue="Cartões de crédito com limite, dia de fechamento e dia de vencimento (confira no app do banco)." serve="Esses dias decidem em qual fatura cada compra cai, e o limite mostra quanto ainda dá para usar." aparece="Cartões e Início. Não usa cartão? Pule." />}
          itens={cartoes.filter((k) => k.ativo).map((k) => ({ nome: k.rotulo }))}
          href="/configuracoes/cartoes"
        >
          <JanelaCadastro rotulo="Novo cartão">
            <FormularioCartao membros={membros} contas={contas.filter((c) => c.ativa && c.tipo !== "livre")} />
          </JanelaCadastro>
        </Passo>
      );
    }
    case "categorias": {
      const categorias = await getCategorias(casa.id);
      const principais = categorias.filter((c) => !c.pai_id && c.ativa);
      return (
        <Passo
          texto={<Explica oQue="Como vocês agrupam os gastos e as receitas (ex.: Mercado, Moradia, Pets, Salário). Dá para criar subcategorias (Pets › Ração)." serve="Planejar quanto gastar em cada uma e ver para onde o dinheiro foi. Marque como essencial o que não dá para cortar." aparece="Planejamento e gráficos do Início. Comece pelas principais; o resto vem com o uso." />}
          itens={principais.map((c) => {
            const subs = categorias.filter((s) => s.pai_id === c.id && s.ativa).map((s) => s.nome);
            return { nome: `${c.nome} (${c.tipo})${subs.length ? ` › ${subs.join(", ")}` : ""}` };
          })}
          href="/configuracoes/categorias"
        >
          <JanelaCadastro rotulo="Nova categoria">
            <FormularioCategoria principais={principais} />
          </JanelaCadastro>
        </Passo>
      );
    }
    case "contasFixas":
    case "entradas": {
      const tipo = chave === "entradas" ? "receita" : "despesa";
      const [ctx, recorrencias] = await Promise.all([carregarContexto(casa.id, mes, tipo), getRecorrenciasMes(casa.id, mes)]);
      const comuns = {
        categorias: ctx.opcoes.categorias, contas: ctx.opcoes.contas, membros: ctx.opcoes.membros,
        usuarioId: ctx.usuarioId, mesPadrao: mesParam(mes),
      };
      const itens = recorrencias.filter((r) => r.tipo === tipo).map((r) => ({ nome: r.descricao }));
      if (tipo === "receita") {
        return (
          <Passo
            texto={<Explica oQue="O que vocês esperam receber: o salário (fixa), uma comissão (variável) ou um freela combinado (avulsa)." serve="Montar a renda planejada do mês e lembrar do que ainda não entrou." aparece="Contas do mês › A receber, com o botão Receber." />}
            itens={itens}
            href="/contas"
          >
            <JanelaCadastro rotulo="Nova conta a receber"
              descricao="Escolha o tipo: fixa (salário), variável (comissão) ou avulsa (um freela combinado).">
              <FormularioRecorrencia tipo="receita" cartoes={[]} {...comuns} />
            </JanelaCadastro>
          </Passo>
        );
      }
      return (
        <Passo
          texto={<Explica oQue="O que vocês têm a pagar: aluguel e assinaturas (fixa), luz e água (variável, com um valor planejado; ao pagar você informa o real) ou IPVA (avulsa). Assinatura no cartão? Escolha a forma Cartão de crédito." serve="Avisos de vencimento e o planejado de cada categoria no mês." aparece="Contas do mês › A pagar, com o botão Pagar." />}
          itens={itens}
          href="/contas/pagar"
        >
          <div className="flex flex-wrap justify-end gap-2">
            <JanelaCadastro rotulo="Nova conta a pagar"
              descricao="Escolha o tipo: fixa (aluguel), variável (luz) ou avulsa (IPVA).">
              <FormularioRecorrencia tipo="despesa" cartoes={ctx.opcoes.cartoes} {...comuns} />
            </JanelaCadastro>
          </div>
        </Passo>
      );
    }
    case "dividas": {
      const dividas = await getDividas(casa.id);
      return (
        <Passo
          texto={<Explica oQue="Empréstimos, financiamentos, acordos e impostos atrasados: o valor original, o do acordo (se negociaram), em quantas parcelas e quantas já foram pagas antes do app." serve="Mostrar o saldo, o % quitado, quantas parcelas faltam e, com acordo, quanto vocês economizaram." aparece="Dívidas e Início. Sem dívidas? Ótimo, pule." />}
          itens={dividas.map((d) => ({ nome: d.credor }))}
          href="/dividas"
        >
          <JanelaCadastro rotulo="Nova dívida">
            <FormularioDivida hoje={hoje} />
          </JanelaCadastro>
        </Passo>
      );
    }
    case "metas": {
      const [metas, contas] = await Promise.all([getMetas(casa.id), getContas(casa.id)]);
      return (
        <Passo
          texto={<Explica oQue="Dinheiro separado para um objetivo: viagem, carro, reforma. Comece pela reserva de emergência." serve="Mostrar quanto guardar por mês para chegar na data e quantos meses de gastos essenciais a reserva cobre." aparece="Metas e Início." />}
          itens={metas.map((m) => ({ nome: m.nome }))}
          href="/metas"
        >
          <JanelaCadastro rotulo="Nova meta">
            <FormularioMeta contas={opcoesConta(contas)} />
          </JanelaCadastro>
        </Passo>
      );
    }
  }
}

function Passo({ texto, itens, href, children }: {
  texto: ReactNode; itens: { nome: string; cor?: string }[]; href: string; children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="text-sm text-zinc-700 dark:text-zinc-300">{texto}</div>
      <div className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Já cadastrado ({itens.length})</h3>
        {itens.length === 0 ? (
          <p className="text-sm text-zinc-500">Nada ainda.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {itens.map((i, k) => (
              <li key={`${i.nome}-${k}`} className="inline-flex items-center gap-1.5 rounded-full border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-700">
                {i.cor && <span aria-hidden className="size-2.5 rounded-full" style={{ backgroundColor: i.cor }} />}
                {i.nome}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link href={href} className="text-sm text-emerald-700 underline dark:text-emerald-400">Abrir a tela completa →</Link>
        {children}
      </div>
    </div>
  );
}

/** O que é · para que serve · onde aparece depois: o mesmo formato em todos os passos. */
function Explica({ oQue, serve, aparece }: { oQue: string; serve: string; aparece: string }) {
  return (
    <dl className="grid gap-2 sm:grid-cols-[auto_1fr] sm:gap-x-3">
      <dt className="font-semibold text-zinc-900 dark:text-zinc-100">O que é</dt><dd>{oQue}</dd>
      <dt className="font-semibold text-zinc-900 dark:text-zinc-100">Para que serve</dt><dd>{serve}</dd>
      <dt className="font-semibold text-zinc-900 dark:text-zinc-100">Onde aparece</dt><dd>{aparece}</dd>
    </dl>
  );
}
