"use client";

import { useActionState } from "react";
import { Retorno } from "@/components/formularios";
import { Botao, Campo } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { salvarNome, trocarSenha } from "@/lib/acoes-carteira";

export function FormularioNome({ nome }: { nome: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarNome, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <Campo rotulo="Nome completo" id="perfil-nome" name="nome" autoComplete="name" required minLength={2} maxLength={80}
        defaultValue={estado?.valores?.nome ?? nome} />
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : "Salvar nome"}</Botao>
    </form>
  );
}

export function FormularioSenha() {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(trocarSenha, undefined);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo rotulo="Nova senha" id="perfil-senha" name="senha" type="password" autoComplete="new-password" minLength={8} required />
        <Campo rotulo="Repita a nova senha" id="perfil-confirmar" name="confirmar" type="password" autoComplete="new-password" minLength={8} required />
      </div>
      <Retorno estado={estado} />
      <Botao type="submit" variante="secundario" disabled={pendente} className="self-start">{pendente ? "Trocando…" : "Trocar senha"}</Botao>
    </form>
  );
}
