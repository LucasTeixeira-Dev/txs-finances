import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Carregando, Etiqueta, QuadradoCor } from "@/components/ui";
import { getCasa, getCategorias, type Categoria } from "@/lib/dados";
import { AcoesRegistro } from "../acoes-registro";
import { gerenciarCategoria } from "./actions";
import { FormularioCategoria } from "./formulario";

export const metadata: Metadata = { title: "Categorias · Configurações" };

export default function PaginaCategorias() {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const casa = await getCasa();
  const categorias = await getCategorias(casa.id);
  const principais = categorias.filter((c) => !c.pai_id);
  const ativas = categorias.filter((c) => c.ativa);
  const inativas = categorias.filter((c) => !c.ativa);

  return (
    <>
      <Card titulo="Nova categoria">
        <FormularioCategoria principais={principais.filter((c) => c.ativa)} />
      </Card>

      {(["despesa", "receita"] as const).map((tipo) => {
        const doTipo = ativas.filter((c) => c.tipo === tipo);
        return (
          <Card key={tipo} titulo={`${tipo === "despesa" ? "Despesas" : "Receitas"} (${doTipo.length})`}>
            {doTipo.length === 0 ? (
              <p className="text-sm text-zinc-500">Nenhuma categoria de {tipo} ainda.</p>
            ) : (
              <Arvore categorias={doTipo} todas={categorias} principais={principais} />
            )}
          </Card>
        );
      })}

      {inativas.length > 0 && (
        <Card titulo={`Inativas (${inativas.length})`}>
          <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {inativas.map((c) => <Item key={c.id} c={c} todas={categorias} principais={principais} />)}
          </ul>
        </Card>
      )}
    </>
  );
}

type PropsArvore = { categorias: Categoria[]; todas: Categoria[]; principais: Categoria[] };

/** Principais e, logo abaixo de cada uma, as subcategorias (recuadas). */
function Arvore({ categorias, todas, principais }: PropsArvore) {
  const ids = new Set(categorias.map((c) => c.id));
  // subcategoria ativa cujo pai está inativo aparece como raiz, para não sumir
  const raizes = categorias.filter((c) => !c.pai_id || !ids.has(c.pai_id));
  return (
    <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
      {raizes.map((pai) => (
        <li key={pai.id}>
          <ul>
            <Item c={pai} todas={todas} principais={principais} />
            {categorias.filter((f) => f.pai_id === pai.id).map((f) => (
              <Item key={f.id} c={f} todas={todas} principais={principais} sub />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function Item({ c, todas, principais, sub = false }: { c: Categoria; todas: Categoria[]; principais: Categoria[]; sub?: boolean }) {
  const nomePai = c.pai_id ? todas.find((x) => x.id === c.pai_id)?.nome : null;
  const temFilhas = todas.some((x) => x.pai_id === c.id);
  return (
    <li className={`flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between ${sub ? "border-l-2 border-zinc-200 pl-4 sm:ml-4 dark:border-zinc-800" : ""}`}>
      <div className="flex flex-col gap-1 text-sm">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          <QuadradoCor cor={c.cor} />
          {c.nome}
          {c.tipo === "despesa" && c.essencial && <Etiqueta>Essencial</Etiqueta>}
          {!c.ativa && <Etiqueta>Inativa</Etiqueta>}
        </span>
        {nomePai && <span className="text-zinc-500">Subcategoria de {nomePai}</span>}
      </div>
      <div className="sm:w-80">
        <AcoesRegistro
          nome={c.nome}
          ativo={c.ativa}
          gerenciar={gerenciarCategoria.bind(null, c.id)}
          edicao={<FormularioCategoria categoria={c} principais={principais} temFilhas={temFilhas} />}
        />
      </div>
    </li>
  );
}
