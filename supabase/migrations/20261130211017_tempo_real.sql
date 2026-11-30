-- TxS Finances • Migration 0002 • Tempo real
-- Publica as tabelas no Supabase Realtime para a tela de um membro se atualizar
-- quando o outro lançar algo. O Realtime respeita o RLS: cada um só recebe eventos da própria casa.
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['lancamentos', 'compras_cartao', 'faturas', 'recorrencias', 'orcamento_itens',
                             'dividas', 'movimentos_divida', 'metas', 'contas', 'cartoes', 'categorias', 'membros']
    loop
      if not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;
