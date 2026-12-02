"use client";

import { useState, type ComponentProps } from "react";
import { estiloEntrada } from "@/components/ui";
import { REGRAS_SENHA, SENHA_MAX } from "@/lib/senha";

function IconeOlho({ aberto }: { aberto: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-5">
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {!aberto && <path d="M3 3l18 18" />}
    </svg>
  );
}

/** Campo de senha com o "olhinho" para mostrar o que foi digitado e conferir antes de enviar. */
export function CampoSenha({ rotulo, id, ...props }: Omit<ComponentProps<"input">, "type"> & { rotulo: string; id: string }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-medium text-zinc-700 dark:text-zinc-300">{rotulo}</label>
      <div className="relative">
        <input id={id} type={visivel ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false}
          className={`${estiloEntrada} w-full pr-11`} {...props} />
        <button type="button" onClick={() => setVisivel((v) => !v)} aria-controls={id} aria-pressed={visivel}
          aria-label={visivel ? "Ocultar senha" : "Mostrar senha"} title={visivel ? "Ocultar senha" : "Mostrar senha"}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-zinc-500 hover:text-zinc-800 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:hover:text-zinc-200">
          <IconeOlho aberto={!visivel} />
        </button>
      </div>
    </div>
  );
}

/** Campo de senha nova com a lista de regras marcada enquanto a pessoa digita (✓/○ e texto, nunca só cor). */
export function CampoSenhaNova({ id, name = "senha", rotulo = "Senha" }: { id: string; name?: string; rotulo?: string }) {
  const [senha, setSenha] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <CampoSenha rotulo={rotulo} id={id} name={name} autoComplete="new-password" required minLength={8}
        maxLength={SENHA_MAX} aria-describedby={`${id}-regras`} value={senha} onChange={(e) => setSenha(e.target.value)} />
      <ul id={`${id}-regras`} className="grid gap-1 text-xs sm:grid-cols-2" aria-live="polite">
        {REGRAS_SENHA.map((r) => {
          const ok = r.ok(senha);
          return (
            <li key={r.id} className={ok ? "text-emerald-700 dark:text-emerald-400" : "text-zinc-500"}>
              <span aria-hidden>{ok ? "✓" : "○"}</span> {r.rotulo}
              <span className="sr-only">{ok ? " (ok)" : " (falta)"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
