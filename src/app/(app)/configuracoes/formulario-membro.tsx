"use client";

import { useActionState } from "react";
import { Botao, Campo, Mensagem, SeletorCor } from "@/components/ui";
import { adicionarMembro, type EstadoForm } from "./actions";

export function FormularioMembro({ coresUsadas }: { coresUsadas: string[] }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(adicionarMembro, undefined);
  return (
    <form action={acao} className="flex flex-col gap-4">
      <Campo rotulo="E-mail da pessoa (ela precisa ter criado a conta)" id="email" name="email" type="email" required />
      <SeletorCor nome="cor" indisponiveis={coresUsadas} />
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente}>{pendente ? "Adicionando…" : "Adicionar membro"}</Botao>
    </form>
  );
}
