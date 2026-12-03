"use client";

import { useActionState, useId, useState } from "react";
import { Botao, Campo, Dica, Mensagem, Selecao } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import { TIPOS_CONTA } from "@/lib/cadastros";
import type { Conta, Membro } from "@/lib/dados";
import { valorParaCampo } from "@/lib/format";
import { salvarConta } from "./actions";

type Props = { conta?: Conta; membros: Membro[]; hoje: string };

/** Criar (sem `conta`) ou editar uma conta. */
export function FormularioConta({ conta, membros, hoje }: Props) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarConta, undefined);
  const p = useId();
  const v = estado?.valores;
  const [tipo, setTipo] = useState<string>(v?.tipo ?? conta?.tipo ?? "corrente");
  const livre = tipo === "livre";

  return (
    <form action={acao} className="flex flex-col gap-4">
      {conta && <input type="hidden" name="id" value={conta.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" id={`${p}-nome`} name="nome" required maxLength={60} defaultValue={v?.nome ?? conta?.nome ?? ""} />
        <Selecao rotulo="Tipo" id={`${p}-tipo`} name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          {TIPOS_CONTA.map((t) => (
            <option key={t.valor} value={t.valor}>{t.rotulo}</option>
          ))}
        </Selecao>
        <Campo rotulo="Instituição (opcional)" id={`${p}-instituicao`} name="instituicao" maxLength={60}
          defaultValue={v?.instituicao ?? conta?.instituicao ?? ""} />
        <Selecao rotulo={livre ? "Titular (obrigatório)" : "Titular (opcional)"} id={`${p}-titular`} name="titular_id"
          required={livre} defaultValue={v?.titular_id ?? conta?.titular_id ?? ""}>
          <option value="">{livre ? "Escolha quem é o titular" : "Da carteira (sem titular)"}</option>
          {membros.map((m) => (
            <option key={m.usuario_id} value={m.usuario_id}>{m.nome}</option>
          ))}
        </Selecao>
        {!livre && (
          <>
            <Campo rotulo="Saldo inicial (R$)" id={`${p}-saldo`} name="saldo_inicial" inputMode="decimal" placeholder="0,00"
              defaultValue={v?.saldo_inicial ?? valorParaCampo(conta?.saldo_inicial)} />
            <Campo rotulo="Data do saldo inicial" id={`${p}-data`} name="data_saldo_inicial" type="date" required
              defaultValue={v?.data_saldo_inicial ?? conta?.data_saldo_inicial ?? hoje} />
          </>
        )}
        {livre && <input type="hidden" name="data_saldo_inicial" value={conta?.data_saldo_inicial ?? hoje} />}
      </div>
      <Dica>
        {livre
          ? "Conta livre é o dinheiro pessoal de cada um: o app registra o que vai para ela, mas não controla o saldo."
          : "O saldo inicial é o saldo no começo do dia escolhido. Tudo o que você lançar a partir dele mexe no saldo."}
      </Dica>
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : conta ? "Salvar alterações" : "Criar conta"}
      </Botao>
    </form>
  );
}
