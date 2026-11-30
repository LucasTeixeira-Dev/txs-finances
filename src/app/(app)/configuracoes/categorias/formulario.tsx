"use client";

import { useActionState, useId, useState } from "react";
import { Botao, Caixa, Campo, Dica, Mensagem, Selecao, SeletorCorCategoria } from "@/components/ui";
import type { EstadoForm } from "@/lib/acoes";
import type { Categoria } from "@/lib/dados";
import { salvarCategoria } from "./actions";

type Props = {
  categoria?: Categoria;
  /** categorias principais (sem pai), dos dois tipos */
  principais: Categoria[];
  /** a categoria editada tem subcategorias (então não pode virar subcategoria) */
  temFilhas?: boolean;
};

/** Criar (sem `categoria`) ou editar uma categoria. O tipo só é escolhido na criação. */
export function FormularioCategoria({ categoria, principais, temFilhas = false }: Props) {
  const [estado, acao, pendente] = useActionState<EstadoForm, FormData>(salvarCategoria, undefined);
  const p = useId();
  const v = estado?.valores;
  const [tipo, setTipo] = useState<string>(categoria?.tipo ?? v?.tipo ?? "despesa");
  const opcoesPai = principais.filter((c) => c.tipo === tipo && c.id !== categoria?.id);
  const essencialPadrao = v ? v.essencial === "on" : (categoria?.essencial ?? false);

  return (
    <form action={acao} className="flex flex-col gap-4">
      {categoria && <input type="hidden" name="id" value={categoria.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Nome" id={`${p}-nome`} name="nome" required maxLength={60} defaultValue={v?.nome ?? categoria?.nome ?? ""} />
        {categoria ? (
          <Campo rotulo="Tipo (não muda depois de criada)" id={`${p}-tipo`} readOnly
            value={categoria.tipo === "receita" ? "Receita" : "Despesa"} />
        ) : (
          <Selecao rotulo="Tipo" id={`${p}-tipo`} name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value)}>
            <option value="despesa">Despesa</option>
            <option value="receita">Receita</option>
          </Selecao>
        )}
        {temFilhas ? (
          <Dica>Esta categoria tem subcategorias, então continua sendo principal.</Dica>
        ) : (
          <Selecao rotulo="Subcategoria de (opcional)" id={`${p}-pai`} name="pai_id" defaultValue={v?.pai_id ?? categoria?.pai_id ?? ""}>
            <option value="">Nenhuma (categoria principal)</option>
            {opcoesPai.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}{c.ativa ? "" : " (inativa)"}</option>
            ))}
          </Selecao>
        )}
        {tipo === "despesa" && (
          <div className="flex items-end pb-2">
            <Caixa rotulo="Essencial (moradia, mercado, saúde…)" id={`${p}-essencial`} name="essencial" defaultChecked={essencialPadrao} />
          </div>
        )}
      </div>
      <SeletorCorCategoria nome="cor" padrao={v ? v.cor : categoria?.cor} />
      {estado?.erro && <Mensagem tipo="erro">{estado.erro}</Mensagem>}
      {estado?.ok && <Mensagem tipo="ok">{estado.ok}</Mensagem>}
      <Botao type="submit" disabled={pendente} className="self-start">
        {pendente ? "Salvando…" : categoria ? "Salvar alterações" : "Criar categoria"}
      </Botao>
    </form>
  );
}
