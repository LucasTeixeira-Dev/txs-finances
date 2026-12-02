-- =============================================================================
-- TxS Finances • search_path fixo nas funções recriadas pela migration previstos
-- "create or replace function" apaga a configuração da função; a migration seguranca tinha
-- fixado o search_path de todas (impede que alguém "sequestre" um nome). Volta a fixar e,
-- por garantia, faz o mesmo com qualquer função do public que esteja sem.
-- =============================================================================
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure::text as assinatura
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')  -- funções de extensão ficam de fora
      and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')
  loop
    execute format('alter function %s set search_path = public, pg_temp', f.assinatura);
  end loop;
end $$;
