import { connection } from "next/server";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Botao, Card, Carregando, Mensagem } from "@/components/ui";
import { FILTROS, MAX_MESES } from "@/lib/exportacao";
import { mesAtual, mesParam, somarMeses } from "@/lib/format";
import { getCasa } from "@/lib/dados";

export const metadata: Metadata = { title: "Exportar" };

export default function PaginaExportar({ searchParams }: PageProps<"/exportar">) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="text-2xl font-bold">Exportar</h1>
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const estiloCampo =
  "h-10 rounded-lg border border-zinc-300 bg-white px-3 text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

async function Conteudo({ searchParams }: { searchParams: PageProps<"/exportar">["searchParams"] }) {
  await connection(); // a data de hoje vale na hora da requisição (não no prerender)
  await getCasa(); // só quem é da casa chega aqui
  const params = await searchParams;
  const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const varios = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);
  const atual = mesAtual();
  const de = um(params.de) ?? mesParam(somarMeses(atual, -2));
  const ate = um(params.ate) ?? mesParam(atual);
  const formato = um(params.formato) ?? "xlsx";
  const marcados = new Set(params.erro ? varios(params.f) : ["resumo"]);

  return (
    <Card titulo="O que exportar">
      {/* GET simples: o navegador baixa o arquivo gerado pelo Route Handler /exportar/arquivo */}
      <form action="/exportar/arquivo" method="get" className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">Mês inicial</span>
            <input type="month" name="de" required defaultValue={de} className={estiloCampo} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">Mês final</span>
            <input type="month" name="ate" required defaultValue={ate} className={estiloCampo} />
          </label>
        </div>

        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium text-zinc-700 dark:text-zinc-300">Formato</legend>
          <div className="flex flex-wrap gap-2">
            {[
              { valor: "xlsx", rotulo: "Planilha (xlsx)", dica: "cada item vira uma aba" },
              { valor: "pdf", rotulo: "PDF", dica: "cada item vira uma seção" },
            ].map((f) => (
              <label key={f.valor} className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700">
                <input type="radio" name="formato" value={f.valor} defaultChecked={formato === f.valor} required />
                {f.rotulo} <span className="text-zinc-500">· {f.dica}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1 font-medium text-zinc-700 dark:text-zinc-300">Trazer (marque um ou mais)</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {FILTROS.map((f) => (
              <label key={f.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700">
                <input type="checkbox" name="f" value={f.id} defaultChecked={marcados.has(f.id)} className="mt-0.5 size-4 accent-emerald-700" />
                <span className="flex flex-col">
                  <span className="font-medium">{f.rotulo}</span>
                  <span className="text-xs text-zinc-500">{f.descricao}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {params.erro && <Mensagem tipo="erro">{um(params.erro)}</Mensagem>}
        <p className="text-xs text-zinc-500">
          Até {MAX_MESES} meses por arquivo. Os números são os mesmos do app, calculados pelo banco. O arquivo é gerado na hora e não fica guardado no servidor.
        </p>
        <Botao type="submit" className="self-start">Gerar arquivo</Botao>
      </form>
    </Card>
  );
}
