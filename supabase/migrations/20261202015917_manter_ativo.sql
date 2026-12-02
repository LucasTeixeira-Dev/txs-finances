-- =============================================================================
-- TxS Finances • Manter o projeto ativo (keep-alive)
-- O Supabase grátis pausa o projeto depois de 7 dias sem uso. Um cron diário da
-- Vercel (/api/manter-ativo) chama fn_ping() para registrar atividade.
-- fn_ping() só devolve a hora do banco: não lê nenhuma tabela nem dado.
-- É a ÚNICA função liberada para quem não está logado (anon).
-- =============================================================================

create function fn_ping() returns timestamptz
language sql stable security invoker set search_path = ''
as $$ select now() $$;

comment on function fn_ping() is 'Keep-alive: devolve só a hora do banco, sem ler dados.';

revoke execute on function fn_ping() from public;
grant  execute on function fn_ping() to anon, authenticated;
