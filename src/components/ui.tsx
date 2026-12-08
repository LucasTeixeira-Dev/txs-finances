import type { ComponentProps, ReactNode } from "react";
import { AvisarSucesso } from "@/components/janela";
import { iniciais } from "@/lib/carteira";

/** Componentes visuais simples (Tailwind), sem dependências externas. */

export function Card({ titulo, children, className = "" }: { titulo?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 ${className}`}>
      {titulo && <h2 className="mb-3 text-sm font-semibold text-zinc-500 dark:text-zinc-400">{titulo}</h2>}
      {children}
    </section>
  );
}

/** Bloco de uma pessoa (contas e cartões por titular): fundo cinza, título com a bolinha da cor dela. */
export function BlocoGrupo({ titulo, cor, children }: { titulo: string; cor: string | null; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-lg bg-zinc-100 p-3 dark:bg-zinc-800/60">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
        {cor && <span aria-hidden className="size-3 shrink-0 rounded-full" style={{ backgroundColor: cor }} />}
        {titulo}
      </h3>
      {children}
    </section>
  );
}

export function Botao({ variante = "primario", className = "", ...props }: ComponentProps<"button"> & { variante?: "primario" | "secundario" }) {
  const estilo =
    variante === "primario"
      ? "bg-emerald-700 text-white hover:bg-emerald-800 disabled:bg-emerald-700/50"
      : "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800";
  return (
    <button
      className={`inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-not-allowed ${estilo} ${className}`}
      {...props}
    />
  );
}

export function Campo({ rotulo, id, ...props }: ComponentProps<"input"> & { rotulo: string; id: string }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-zinc-700 dark:text-zinc-300">{rotulo}</span>
      <input id={id} className={estiloEntrada} {...props} />
    </label>
  );
}

/** :read-only só em input/textarea: o <select> também casa com :read-only e ficava cinza, parecendo desativado. */
export const estiloEntrada =
  "h-10 rounded-lg border border-zinc-300 bg-white px-3 text-zinc-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 [&:is(input,textarea):read-only]:bg-zinc-100 [&:is(input,textarea):read-only]:text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:[&:is(input,textarea):read-only]:bg-zinc-800";

export function Selecao({ rotulo, id, children, ...props }: ComponentProps<"select"> & { rotulo: string; id: string }) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-zinc-700 dark:text-zinc-300">{rotulo}</span>
      <select id={id} className={estiloEntrada} {...props}>
        {children}
      </select>
    </label>
  );
}

export function Caixa({ rotulo, id, ...props }: Omit<ComponentProps<"input">, "type"> & { rotulo: string; id: string }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-sm">
      <input id={id} type="checkbox" className="size-4 accent-emerald-700" {...props} />
      <span className="text-zinc-700 dark:text-zinc-300">{rotulo}</span>
    </label>
  );
}

/** Bloco que abre e fecha (Pagar, Editar…), sem JavaScript: usa <details>. */
export function Expansivel({ rotulo, children, destaque = false }: { rotulo: string; children: ReactNode; destaque?: boolean }) {
  return (
    <details className="group open:basis-full">
      <summary
        className={`inline-flex cursor-pointer list-none items-center rounded-lg px-3 py-1.5 text-sm font-medium [&::-webkit-details-marker]:hidden ${
          destaque
            ? "bg-emerald-700 text-white hover:bg-emerald-800"
            : "border border-zinc-300 text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
        }`}
      >
        {rotulo}
      </summary>
      <div className="mt-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">{children}</div>
    </details>
  );
}

/** Texto de apoio abaixo de um campo. */
export function Dica({ children }: { children: ReactNode }) {
  return <p className="text-xs text-zinc-500">{children}</p>;
}

/** "O que é isso?" que abre uma explicação curta de um número (fechado por padrão). */
export function OQueE({ children }: { children: ReactNode }) {
  return (
    <details className="mt-2">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs text-emerald-700 hover:underline dark:text-emerald-400 [&::-webkit-details-marker]:hidden">
        <span aria-hidden className="inline-flex size-4 items-center justify-center rounded-full border border-current text-[10px] font-bold">?</span>
        O que é isso?
      </summary>
      <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{children}</p>
    </details>
  );
}

/** Etiqueta de situação: sempre com texto (nunca só cor). */
export function Etiqueta({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full border border-zinc-300 px-2 py-0.5 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
      {children}
    </span>
  );
}

export function Mensagem({ tipo, children }: { tipo: "erro" | "ok"; children: ReactNode }) {
  const estilo =
    tipo === "erro"
      ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
      : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200";
  return (
    <p role={tipo === "erro" ? "alert" : "status"} className={`rounded-lg border px-3 py-2 text-sm ${estilo}`}>
      {children}
      {/* dentro de uma janela de cadastro, o sucesso fecha a janela */}
      {tipo === "ok" && <AvisarSucesso texto={typeof children === "string" ? children : "Salvo!"} />}
    </p>
  );
}

/** Linha "rótulo .... valor" usada nos resumos. */
export function Linha({ rotulo, valor, destaque = false, negativo = false }: { rotulo: string; valor: string; destaque?: boolean; negativo?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-1 text-sm ${destaque ? "border-t border-zinc-200 pt-2 font-semibold dark:border-zinc-800" : ""}`}>
      <span className="text-zinc-600 dark:text-zinc-400">{rotulo}</span>
      <span className={`tabular-nums ${negativo ? "text-red-700 dark:text-red-400" : "text-zinc-900 dark:text-zinc-100"}`}>{valor}</span>
    </div>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return <p className="animate-pulse text-sm text-zinc-500">{texto}</p>;
}

/** Cores fixas que podem ser escolhidas para cada pessoa (contraste AA sobre branco). */
export const CORES_PESSOA = [
  { nome: "Azul", valor: "#2563EB" },
  { nome: "Rosa", valor: "#DB2777" },
  { nome: "Verde", valor: "#15803D" },
  { nome: "Laranja", valor: "#C2410C" },
  { nome: "Roxo", valor: "#7C3AED" },
  { nome: "Ciano", valor: "#0E7490" },
] as const;

export function SeletorCor({ nome, padrao, indisponiveis = [] }: { nome: string; padrao?: string; indisponiveis?: string[] }) {
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1 font-medium text-zinc-700 dark:text-zinc-300">Cor da pessoa (fixa, usada nas compras de cartão)</legend>
      <div className="flex flex-wrap gap-2">
        {CORES_PESSOA.map((cor) => {
          const ocupada = indisponiveis.map((c) => c.toUpperCase()).includes(cor.valor);
          return (
            <label key={cor.valor} className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${ocupada ? "opacity-40" : "cursor-pointer"} border-zinc-300 dark:border-zinc-700`}>
              <input type="radio" name={nome} value={cor.valor} defaultChecked={cor.valor === padrao} disabled={ocupada} required />
              <span aria-hidden className="size-4 rounded-full" style={{ backgroundColor: cor.valor }} />
              {cor.nome}
              {ocupada && <span className="sr-only">(já usada)</span>}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Cores opcionais das categorias. Paleta diferente da das pessoas e exibida como quadrado
 * (pessoas são círculos), para não confundir com a cor de quem usou o cartão.
 */
export const CORES_CATEGORIA = [
  { nome: "Âmbar", valor: "#B45309" },
  { nome: "Esmeralda", valor: "#047857" },
  { nome: "Céu", valor: "#0369A1" },
  { nome: "Índigo", valor: "#4338CA" },
  { nome: "Fúcsia", valor: "#A21CAF" },
  { nome: "Vermelho", valor: "#B91C1C" },
  { nome: "Ardósia", valor: "#475569" },
] as const;

export function QuadradoCor({ cor }: { cor: string | null }) {
  if (!cor) return null;
  return <span aria-hidden className="inline-block size-3 shrink-0 rounded-sm" style={{ backgroundColor: cor }} />;
}

export function SeletorCorCategoria({ nome, padrao }: { nome: string; padrao?: string | null }) {
  return (
    <fieldset className="flex flex-col gap-2 text-sm">
      <legend className="mb-1 font-medium text-zinc-700 dark:text-zinc-300">Cor (opcional)</legend>
      <div className="flex flex-wrap gap-2">
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700">
          <input type="radio" name={nome} value="" defaultChecked={!padrao} />
          Sem cor
        </label>
        {CORES_CATEGORIA.map((cor) => (
          <label key={cor.valor} className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-300 px-3 py-2 dark:border-zinc-700">
            <input type="radio" name={nome} value={cor.valor} defaultChecked={cor.valor === padrao?.toUpperCase()} />
            <QuadradoCor cor={cor.valor} />
            {cor.nome}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Avatar da pessoa: a foto (link temporário do Storage) ou, sem foto, as iniciais sobre a cor dela
 * (paleta com contraste AA para texto branco). Decorativo: o nome sempre aparece ao lado, por isso aria-hidden.
 */
export function Avatar({ nome, cor, foto, tamanho = "md" }: {
  nome: string; cor?: string | null; foto?: string | null; tamanho?: "sm" | "md" | "lg";
}) {
  const medida = { sm: "size-7 text-xs", md: "size-9 text-sm", lg: "size-16 text-xl" }[tamanho];
  if (foto) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- link assinado e temporário do Storage; já vem em 256×256
      <img src={foto} alt="" aria-hidden className={`shrink-0 rounded-full object-cover ${medida}`}
        style={{ boxShadow: `0 0 0 2px ${cor ?? "#52525B"}` }} />
    );
  }
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${medida}`}
      style={{ backgroundColor: cor ?? "#52525B" }}>
      {iniciais(nome)}
    </span>
  );
}
