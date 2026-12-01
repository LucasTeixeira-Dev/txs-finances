"use client";

import { useActionState, useState } from "react";
import { Botao, Campo, Mensagem } from "@/components/ui";
import { criarConta, entrar, type EstadoLogin } from "./actions";

export function FormularioLogin() {
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [estadoEntrar, acaoEntrar, entrando] = useActionState<EstadoLogin, FormData>(entrar, undefined);
  const [estadoCriar, acaoCriar, criando] = useActionState<EstadoLogin, FormData>(criarConta, undefined);

  const estado = modo === "entrar" ? estadoEntrar : estadoCriar;
  const pendente = entrando || criando;

  return (
    <form action={modo === "entrar" ? acaoEntrar : acaoCriar} className="flex flex-col gap-4">
      {modo === "criar" && (
        <Campo rotulo="Nome completo" id="nome" name="nome" autoComplete="name" minLength={2} maxLength={80} required />
      )}
      <Campo rotulo="E-mail" id="email" name="email" type="email" autoComplete="email" required />
      <Campo
        rotulo="Senha"
        id="senha"
        name="senha"
        type="password"
        minLength={8}
        autoComplete={modo === "entrar" ? "current-password" : "new-password"}
        required
      />

      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}

      <Botao type="submit" disabled={pendente}>
        {pendente ? "Aguarde…" : modo === "entrar" ? "Entrar" : "Criar conta"}
      </Botao>

      <button
        type="button"
        onClick={() => setModo(modo === "entrar" ? "criar" : "entrar")}
        className="text-sm text-emerald-700 underline-offset-4 hover:underline dark:text-emerald-400"
      >
        {modo === "entrar" ? "Primeiro acesso? Criar conta" : "Já tenho conta. Entrar"}
      </button>
    </form>
  );
}
