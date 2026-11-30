-- TxS Finances • Migration 0004 • Permissões (GRANT) das tabelas e views para usuários logados
--
-- Projetos novos do Supabase não dão mais acesso automático às tabelas do schema public
-- para os papéis da API (anon/authenticated). Sem GRANT, o PostgREST responde
-- "permission denied" (403) antes mesmo de o RLS ser avaliado.
--
-- Regra: o GRANT é o primeiro portão e o RLS o segundo. Cada permissão abaixo espelha
-- exatamente as políticas de RLS que já existem (nada além disso):
--   • anon (sem login): nenhuma permissão;
--   • casas/membros: criados só pelas funções security definer (fn_criar_casa, fn_adicionar_membro);
--   • audit_log: escrito só pelo trigger security definer (tg_auditar), leitura para membros;
--   • views: todas com security_invoker = true, então o RLS das tabelas continua valendo.
--
-- Toda tabela ou view nova precisa do próprio GRANT na mesma migration.

-- Leitura: todas as tabelas e views (o RLS filtra pela casa)
grant select on
  casas, perfis, membros, audit_log,
  contas, cartoes, categorias, recorrencias, lancamentos, faturas,
  compras_cartao, parcelas_cartao, dividas, movimentos_divida, metas, orcamento_itens,
  vw_caixa_mensal, vw_cartao_pessoa, vw_consumo_itens, vw_faturas, vw_gastos_categoria,
  vw_limite_cartoes, vw_parcelas, vw_saldo_contas, vw_saldo_dividas, vw_saldo_metas
to authenticated;

-- Escrita: tabelas com a política "membros_da_casa" (ALL)
grant insert, update, delete on
  contas, cartoes, categorias, recorrencias, lancamentos, faturas,
  compras_cartao, parcelas_cartao, dividas, movimentos_divida, metas, orcamento_itens
to authenticated;

-- Só o nome é editável (políticas alterar_casa e alterar_proprio_perfil)
grant update (nome) on casas, perfis to authenticated;

-- Admin remove membro (política remover_membro)
grant delete on membros to authenticated;
