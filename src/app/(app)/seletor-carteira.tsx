"use client";

import Link from "next/link";
import { trocarCarteira } from "@/lib/acoes-carteira";

type Opcao = { id: string; nome: string };

/** Troca a carteira ativa: ao escolher, envia na hora (sem JS, o botão "Trocar" faz o mesmo). */
export function SeletorCarteira({ carteiras, ativa }: { carteiras: Opcao[]; ativa: string }) {
  return (
    <div className="flex flex-col gap-1">
      <form action={trocarCarteira} className="flex items-center gap-2">
        <label htmlFor="seletor-carteira" className="sr-only">Carteira ativa</label>
        <select id="seletor-carteira" name="carteira" defaultValue={ativa} key={ativa}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className="h-9 w-full min-w-0 rounded-lg border border-zinc-300 bg-white px-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
          {carteiras.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
        <noscript>
          <button type="submit" className="text-emerald-700 dark:text-emerald-400">Trocar</button>
        </noscript>
      </form>
      <Link href="/carteira/nova" className="text-emerald-700 hover:underline dark:text-emerald-400">+ Nova carteira</Link>
    </div>
  );
}
