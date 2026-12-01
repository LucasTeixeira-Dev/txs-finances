"use client";

import { useState } from "react";
import { Campo } from "@/components/ui";
import { REGRAS_SENHA, SENHA_MAX } from "@/lib/senha";

/** Campo de senha nova com a lista de regras marcada enquanto a pessoa digita (✓/○ e texto, nunca só cor). */
export function CampoSenhaNova({ id, name = "senha", rotulo = "Senha" }: { id: string; name?: string; rotulo?: string }) {
  const [senha, setSenha] = useState("");
  return (
    <div className="flex flex-col gap-2">
      <Campo rotulo={rotulo} id={id} name={name} type="password" autoComplete="new-password" required minLength={8}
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
