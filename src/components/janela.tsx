"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

/** Dentro de uma janela de cadastro ou de um Expansivel, avisa que o formulário salvou (fecha). Fora deles, não faz nada. */
const SucessoNaJanela = createContext<((texto: string) => void) | null>(null);

/**
 * Usado pela `Mensagem` de sucesso: quando ela aparece dentro de uma janela, a janela fecha e mostra
 * o aviso ao lado do botão. Assim nenhum formulário precisa saber que está numa janela.
 */
export function AvisarSucesso({ texto }: { texto: string }) {
  const avisar = useContext(SucessoNaJanela);
  useEffect(() => {
    avisar?.(texto);
  }, [avisar, texto]);
  return null;
}

/** Aviso verde de sucesso ao lado do botão, que some sozinho em 5 segundos. */
function useAviso() {
  const [aviso, setAviso] = useState<string | null>(null);
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 5000);
    return () => clearTimeout(t);
  }, [aviso]);
  return [aviso, setAviso] as const;
}

const estiloAviso = "rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200";

/**
 * Botão que abre um formulário embaixo (Editar, Pagar, Remover, Guardar…). Quando o formulário salva,
 * fecha sozinho, mostra o aviso ao lado e o formulário volta limpo. Com erro, continua aberto.
 */
export function Expansivel({ rotulo, children, destaque = false }: { rotulo: string; children: ReactNode; destaque?: boolean }) {
  const painel = useRef<HTMLDetailsElement>(null);
  // Muda a cada sucesso: o conteúdo é recriado e o formulário volta limpo (sem a mensagem antiga).
  // O conteúdo fica sempre na página (a busca do navegador acha o texto da Ajuda, por exemplo).
  const [versao, setVersao] = useState(0);
  const [aviso, setAviso] = useAviso();

  const aoSalvar = useCallback((texto: string) => {
    setAviso(texto);
    if (painel.current) painel.current.open = false;
    setVersao((v) => v + 1);
  }, [setAviso]);

  return (
    <>
      <details ref={painel} className="group open:basis-full"
        onToggle={(e) => { if (e.currentTarget.open) setAviso(null); }}>
        <summary
          className={`inline-flex cursor-pointer list-none items-center rounded-lg px-3 py-1.5 text-sm font-medium [&::-webkit-details-marker]:hidden ${
            destaque
              ? "bg-emerald-700 text-white hover:bg-emerald-800"
              : "border border-zinc-300 text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"
          }`}
        >
          {rotulo}
        </summary>
        <div key={versao} className="mt-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
          <SucessoNaJanela.Provider value={aoSalvar}>{children}</SucessoNaJanela.Provider>
        </div>
      </details>
      {aviso && <p role="status" className={estiloAviso}>{aviso}</p>}
    </>
  );
}

type Props = {
  /** texto do botão que abre (ex.: "Nova conta fixa") */
  rotulo: string;
  /** título dentro da janela (padrão: o rótulo) */
  titulo?: string;
  descricao?: ReactNode;
  /** novo: botão verde "+ Rótulo", à direita (cadastros) · acao: botão verde, à esquerda (ex.: "Pagar fatura")
   *  · lista: botão cinza, à esquerda (ex.: "Ver compras") */
  variante?: "novo" | "acao" | "lista";
  children: ReactNode;
};

/**
 * Botão que abre o conteúdo numa janela por cima da tela: "+ Novo…" para cadastros ou um botão cinza para listas.
 * Fecha no X, no Esc, clicando fora ou quando o formulário salva; a cada abertura o formulário começa limpo.
 */
export function JanelaCadastro({ rotulo, titulo = rotulo, descricao, variante = "novo", children }: Props) {
  const janela = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const [aberta, setAberta] = useState(false);
  const [aviso, setAviso] = useAviso();

  function abrir() {
    setAviso(null);
    setAberta(true); // o formulário só existe com a janela aberta: cada abertura começa limpa
    janela.current?.showModal();
  }

  function fechar() {
    janela.current?.close(); // dispara onClose, que tira o formulário
  }

  const aoSalvar = useCallback((texto: string) => {
    setAviso(texto);
    janela.current?.close();
  }, [setAviso]);

  return (
    <div className={`flex flex-col gap-2 ${variante === "novo" ? "items-end" : "items-start"}`}>
      {variante === "novo" ? (
        <button type="button" onClick={abrir}
          className="inline-flex h-10 items-center justify-center gap-1 rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white transition-colors hover:bg-emerald-800">
          <span aria-hidden className="text-lg leading-none">+</span> {rotulo}
        </button>
      ) : (
        <button type="button" onClick={abrir} aria-haspopup="dialog"
          className={`inline-flex items-center rounded-lg px-3 py-1.5 text-sm font-medium ${variante === "acao"
            ? "bg-emerald-700 text-white hover:bg-emerald-800"
            : "border border-zinc-300 text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-800"}`}>
          {rotulo}
        </button>
      )}
      <p role="status" className={aviso ? estiloAviso : "sr-only"}>
        {aviso ?? ""}
      </p>

      <dialog ref={janela} aria-labelledby={idTitulo} onClose={() => setAberta(false)}
        onClick={(e) => { if (e.target === e.currentTarget) fechar(); }}
        className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/60 sm:m-auto sm:max-w-2xl sm:rounded-2xl dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          <h2 id={idTitulo} className="text-base font-semibold">{titulo}</h2>
          <button type="button" onClick={fechar} aria-label="Fechar"
            className="flex size-9 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">
            <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="size-5">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="flex flex-col gap-4 p-4">
          {descricao && <div className="text-sm text-zinc-600 dark:text-zinc-400">{descricao}</div>}
          <SucessoNaJanela.Provider value={aoSalvar}>
            {aberta && children}
          </SucessoNaJanela.Provider>
        </div>
      </dialog>
    </div>
  );
}
