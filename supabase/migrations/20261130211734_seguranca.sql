-- TxS Finances • Migration 0003 • Ajustes de segurança (apontados pelo Security Advisor do Supabase)
--
-- 1) search_path fixo em todas as funções: impede que alguém "sequestre" um nome
--    (ex.: criando uma função homônima em outro schema) para mudar o comportamento.
-- 2) Funções internas (helpers do RLS e triggers) não podem ser chamadas sem login.
-- 3) Funções de cálculo: só usuários logados executam (o RLS continua filtrando a casa).

-- 1) search_path ------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as assinatura
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.assinatura);
  end loop;
end $$;

-- 2) Triggers: ninguém chama direto (o trigger dispara sem precisar de EXECUTE) ------
revoke execute on function tg_auditar(), fn_novo_usuario(), tg_compra_antes(), tg_compra_parcelas(),
                           tg_lancamento_antes(), tg_categoria_despesa()
  from public, anon, authenticated;

-- Helpers do RLS: só usuários logados (as políticas são avaliadas como o usuário logado)
revoke execute on function eh_membro(uuid), eh_admin(uuid) from public, anon;
grant  execute on function eh_membro(uuid), eh_admin(uuid) to authenticated;

-- 3) Cálculos e cadastro: só usuários logados -------------------------------------
revoke execute on function fn_recorrencias_mes(uuid, date), fn_entradas_mes(uuid, date), fn_orcamento_mes(uuid, date),
                           fn_gastos_mes(uuid, date), fn_gastos_itens(uuid, date),
                           fn_resumo_mes(uuid, date), fn_indicadores(uuid, date), fn_posicao(uuid),
                           fn_resumo_periodo(uuid, date, date), fn_movimentos_periodo(uuid, date, date),
                           fn_competencia_compra(uuid, date), fn_garantir_fatura(uuid, date)
  from public, anon;
grant  execute on function fn_recorrencias_mes(uuid, date), fn_entradas_mes(uuid, date), fn_orcamento_mes(uuid, date),
                           fn_gastos_mes(uuid, date), fn_gastos_itens(uuid, date),
                           fn_resumo_mes(uuid, date), fn_indicadores(uuid, date), fn_posicao(uuid),
                           fn_resumo_periodo(uuid, date, date), fn_movimentos_periodo(uuid, date, date),
                           fn_competencia_compra(uuid, date), fn_garantir_fatura(uuid, date)
  to authenticated;
