"use client";

import { useActionState } from "react";
import { Botao, Campo, Mensagem, SeletorCor } from "@/components/ui";
import { criarCasa, type EstadoForm } from "./actions";

export function FormularioCasa({ nomeSugerido }: { nomeSugerido: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(criarCasa, undefined);

  return (
    <form action={acao} className="flex flex-col gap-4">
      <Campo rotulo="Nome da casa" id="nomeCasa" name="nomeCasa" placeholder="Ex.: Nossa casa" required />
      <Campo rotulo="Seu nome" id="seuNome" name="seuNome" defaultValue={nomeSugerido} required />
      <SeletorCor nome="cor" padrao="#2563EB" />
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      <Botao type="submit" disabled={pendente}>{pendente ? "Criando…" : "Criar a casa"}</Botao>
    </form>
  );
}
