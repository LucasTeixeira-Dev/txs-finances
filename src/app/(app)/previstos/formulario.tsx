"use client";

import { useActionState, useId } from "react";
import { Retorno } from "@/components/formularios";
import { Botao, Campo, Dica, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Opcao } from "@/lib/cadastros";
import { criarPrevisto } from "./actions";

export function FormularioPrevisto({ categorias, mesPadrao }: { categorias: Opcao[]; mesPadrao: string }) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(criarPrevisto, undefined);
  const p = useId();
  const v = estado?.valores;
  return (
    <form action={acao} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Selecao rotulo="Categoria" id={`${p}-cat`} name="categoria_id" required defaultValue={v?.categoria_id ?? ""}>
          <option value="" disabled>Escolha</option>
          {categorias.map((c) => <option key={c.valor} value={c.valor}>{c.rotulo}</option>)}
        </Selecao>
        <Campo rotulo="Valor por mês (R$)" id={`${p}-valor`} name="valor" required inputMode="decimal" placeholder="0,00"
          defaultValue={v?.valor ?? ""} />
        <Campo rotulo="A partir de" id={`${p}-inicio`} name="inicio_mes" type="month" required defaultValue={v?.inicio_mes ?? mesPadrao} />
      </div>
      <Dica>
        Todo mês esse valor entra na caixinha. Cada gasto da categoria (conta ou cartão) sai dela, e o que sobrar fica para
        o mês seguinte. Numa categoria principal, as subcategorias entram junto.
      </Dica>
      <Retorno estado={estado} />
      <Botao type="submit" disabled={pendente} className="self-start">{pendente ? "Salvando…" : "Cadastrar previsto"}</Botao>
    </form>
  );
}
