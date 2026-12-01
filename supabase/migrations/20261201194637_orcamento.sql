-- TxS Finances • Migration 0007 • Orçamento: copiar do mês anterior (RF21, etapa 5)
--
-- Copia os valores planejados do mês anterior para o mês escolhido, numa transação.
-- Só preenche o que ainda não foi planejado no mês (nunca sobrescreve) e devolve quantos itens copiou.
-- É uma ação manual do casal: nada é copiado sozinho.

create or replace function fn_copiar_orcamento(p_casa uuid, p_mes date)
returns int
language plpgsql set search_path = public, pg_temp as $$
declare
  v_mes   date := fn_mes(p_mes);
  v_total int;
begin
  -- security invoker: o RLS de orcamento_itens só deixa ler e gravar na própria casa
  insert into orcamento_itens (casa_id, competencia, alvo, categoria_id, divida_id, meta_id, membro_id, valor_planejado)
  select o.casa_id, v_mes, o.alvo, o.categoria_id, o.divida_id, o.meta_id, o.membro_id, o.valor_planejado
  from orcamento_itens o
  where o.casa_id = p_casa
    and o.competencia = (v_mes - interval '1 month')::date
  on conflict do nothing;
  get diagnostics v_total = row_count;
  return v_total;
end $$;

revoke execute on function fn_copiar_orcamento(uuid, date) from public, anon;
grant  execute on function fn_copiar_orcamento(uuid, date) to authenticated;
