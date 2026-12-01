"use client";

import { useActionState } from "react";
import { Botao, Campo, Mensagem, SeletorCor } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { criarCarteira } from "@/lib/acoes-carteira";

/**
 * Criar uma carteira (quem cria vira admin).
 * `seuNome`: no cadastro inicial, confirma o nome da pessoa junto; em "Nova carteira" não aparece.
 */
export function FormularioCarteira({ seuNome, botao = "Criar a carteira" }: { seuNome?: string; botao?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(criarCarteira, undefined);

  return (
    <form action={acao} className="flex flex-col gap-4">
      <Campo rotulo="Nome da carteira" id="nomeCarteira" name="nomeCarteira" placeholder="Ex.: Nossa casa, Minha empresa" maxLength={60} required />
      {seuNome !== undefined && (
        <Campo rotulo="Seu nome completo" id="seuNome" name="seuNome" defaultValue={seuNome} autoComplete="name" maxLength={80} required />
      )}
      <SeletorCor nome="cor" padrao="#2563EB" />
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Botao type="submit" disabled={pendente}>{pendente ? "Criando…" : botao}</Botao>
    </form>
  );
}
