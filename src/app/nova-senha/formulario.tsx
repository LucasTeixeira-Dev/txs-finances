"use client";

import { useActionState } from "react";
import { CampoSenha, CampoSenhaNova } from "@/components/senha";
import { Botao, Mensagem } from "@/components/ui";
import { definirNovaSenha, type EstadoLogin } from "@/app/login/actions";

export function FormularioNovaSenha() {
  const [estado, acao, pendente] = useActionState<EstadoLogin, FormData>(definirNovaSenha, undefined);
  return (
    <form action={acao} className="flex flex-col gap-4">
      <CampoSenhaNova id="nova-senha" rotulo="Nova senha" />
      <CampoSenha rotulo="Repita a nova senha" id="nova-senha-confirmar" name="confirmar" autoComplete="new-password" required />
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Botao type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Salvar e entrar"}</Botao>
    </form>
  );
}
