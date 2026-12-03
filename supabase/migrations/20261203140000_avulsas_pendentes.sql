-- Início › Ver detalhes: "Contas fixas pendentes" passa a somar também as contas avulsas a pagar
-- ainda não pagas (ex.: IPVA cadastrado e não pago). Só muda o fixas_pendentes do resumo do mês:
-- fixas_previstas continua só com as fixas (é a base do indicador "comprometimento com contas fixas").
-- "Ainda falta sair" e "Disponível para gastar" já contavam as avulsas.

-- C17 • Resumo do mês: planejado x realizado (competência) + caixa
create or replace function fn_resumo_mes(p_casa uuid, p_mes date)
returns table (
  competencia date,
  renda_planejada numeric, consumo_planejado numeric, dividas_planejadas numeric,
  metas_planejadas numeric, livre_planejado numeric, sobra_planejada numeric,
  renda numeric, consumo numeric, consumo_conta numeric, consumo_cartao numeric,
  dividas_pagas numeric, guardado_metas numeric, investido numeric, dinheiro_livre numeric, sobra numeric,
  faturas_do_mes numeric, faturas_pagas numeric, faturas_falta_pagar numeric, sobra_caixa numeric,
  fixas_previstas numeric, fixas_pendentes numeric, contas_mensais_pendentes int, contas_mensais_estimado numeric,
  entradas_previstas numeric, entradas_pendentes numeric, renda_fixa numeric, renda_variavel numeric, renda_avulsa numeric,
  falta_sair_mes numeric)
language sql stable set search_path = public, pg_temp as $$
  with o as (
    select bloco, sum(planejado) as plan, sum(realizado) as real,
           sum(greatest(0, planejado - realizado)) as pend
    from fn_orcamento_mes(p_casa, p_mes) group by bloco
  ),
  c as (select * from vw_caixa_mensal where casa_id = p_casa and competencia = fn_mes(p_mes)),
  ci as (select coalesce(sum(valor) filter (where origem = 'conta'), 0) as conta,
                coalesce(sum(valor) filter (where origem = 'cartao'), 0) as cartao
         from vw_consumo_itens where casa_id = p_casa and competencia = fn_mes(p_mes)),
  f as (select coalesce(sum(valor), 0) as valor, coalesce(sum(falta_pagar), 0) as falta
        from vw_faturas where casa_id = p_casa and competencia = fn_mes(p_mes)),
  rc as (select coalesce(sum(valor_previsto) filter (where tipo = 'despesa' and natureza = 'fixa'), 0) as fx_prev,
                coalesce(sum(valor_previsto) filter (where tipo = 'despesa' and natureza in ('fixa', 'avulsa') and valor_realizado is null), 0) as fx_pend,
                (count(*) filter (where tipo = 'despesa' and natureza = 'variavel' and valor_realizado is null))::int as cm_pend,
                coalesce(sum(valor_referencia) filter (where tipo = 'despesa' and natureza = 'variavel' and valor_realizado is null), 0) as cm_est,
                coalesce(sum(valor_previsto) filter (where tipo = 'receita'), 0) as en_prev,
                coalesce(sum(valor_previsto) filter (where tipo = 'receita' and valor_realizado is null), 0) as en_pend
         from fn_recorrencias_mes(p_casa, p_mes)),
  rn as (select coalesce(sum(l.valor) filter (where l.natureza_receita = 'fixa'), 0)     as fixa,
                coalesce(sum(l.valor) filter (where l.natureza_receita = 'variavel'), 0) as variavel,
                coalesce(sum(l.valor) filter (where l.natureza_receita = 'avulsa'), 0)   as avulsa
         from lancamentos l join contas cd on cd.id = l.conta_destino_id
         where l.casa_id = p_casa and l.tipo = 'receita' and l.status = 'efetivado'
           and l.competencia = fn_mes(p_mes) and cd.tipo <> 'livre'),
  v as (
    select
      coalesce((select plan from o where bloco = 'receitas'), 0) as rp,
      coalesce((select plan from o where bloco = 'consumo'), 0)  as cp,
      coalesce((select plan from o where bloco = 'dividas'), 0)  as dp,
      coalesce((select plan from o where bloco = 'metas'), 0)    as mp,
      coalesce((select plan from o where bloco = 'livre'), 0)    as lp,
      coalesce((select real from o where bloco = 'receitas'), 0) as rr,
      coalesce((select real from o where bloco = 'dividas'), 0)  as dr,
      coalesce((select real from o where bloco = 'metas'), 0)    as mr,
      coalesce((select real from o where bloco = 'livre'), 0)    as lr,
      coalesce((select investido from c), 0)                     as ir
  )
  select fn_mes(p_mes),
         v.rp, v.cp, v.dp, v.mp, v.lp, v.rp - v.cp - v.dp - v.mp - v.lp,
         v.rr, ci.conta + ci.cartao, ci.conta, ci.cartao, v.dr, v.mr, v.ir, v.lr,
         v.rr - (ci.conta + ci.cartao) - v.dr - v.mr - v.ir - v.lr,
         f.valor, coalesce((select faturas_pagas from c), 0), f.falta,
         coalesce((select sobra from c), 0),
         rc.fx_prev, rc.fx_pend, rc.cm_pend, rc.cm_est, rc.en_prev, rc.en_pend, rn.fixa, rn.variavel, rn.avulsa,
         -- C17 • ainda falta sair: planejado não realizado (consumo, dívidas, metas, livre) + faturas do mês em aberto
         coalesce((select sum(pend) from o where bloco in ('consumo', 'dividas', 'metas', 'livre')), 0) + f.falta
  from v, ci, f, rc, rn
$$;
