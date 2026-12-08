-- Remove as caixinhas (tabela previstos e a C23): ninguém usava e confundiam com as metas.
-- O planejado da categoria volta a ser o valor digitado no Orçamento ou, sem ele, as contas fixas e
-- avulsas da categoria (C16). Gastos do mês e o detalhe passam a agrupar só pela própria categoria.
-- O histórico de alterações antigo das caixinhas continua guardado (tabela de auditoria).

CREATE OR REPLACE FUNCTION public.fn_orcamento_mes(p_casa uuid, p_mes date)
 RETURNS TABLE(bloco text, ref_id uuid, nome text, essencial boolean, planejado_informado numeric, planejado_padrao numeric, planejado numeric, realizado numeric, diferenca numeric, pct numeric, situacao text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with m as (select fn_mes(p_mes) as mes),
  rec as (select * from fn_recorrencias_mes(p_casa, p_mes)),
  linhas as (
    select case c.tipo when 'receita' then 'receitas' else 'consumo' end as bloco,
           c.id, c.nome, c.essencial,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'categoria' and o.categoria_id = c.id) as inf,
           case
             when c.tipo = 'despesa' then (select sum(f.valor_previsto) from rec f where f.categoria_id = c.id)
             else (select nullif(coalesce((select sum(f.valor_previsto) from rec f where f.categoria_id = c.id), 0)
                               + coalesce((select sum(l.valor) from lancamentos l join contas cd on cd.id = l.conta_destino_id, m
                                           where l.casa_id = p_casa and l.competencia = m.mes and l.status = 'efetivado'
                                             and l.tipo = 'receita' and l.categoria_id = c.id and cd.tipo <> 'livre'
                                             -- o que já entrou sem valor previsto: lançado à mão ou renda variável recebida
                                             and (l.recorrencia_id is null or exists (
                                                   select 1 from recorrencias rx where rx.id = l.recorrencia_id and rx.natureza = 'variavel'))), 0), 0))
           end as pad,
           case
             when c.tipo = 'despesa' then (select sum(i.valor) from vw_consumo_itens i, m
                                   where i.casa_id = p_casa and i.competencia = m.mes and i.categoria_id = c.id)
             else (select sum(l.valor) from lancamentos l join contas cd on cd.id = l.conta_destino_id, m
                    where l.casa_id = p_casa and l.competencia = m.mes and l.status = 'efetivado'
                      and l.tipo = 'receita' and l.categoria_id = c.id and cd.tipo <> 'livre')
           end as real
    from categorias c
    where c.casa_id = p_casa
    union all
    select 'dividas', d.id, d.credor, null,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'divida' and o.divida_id = d.id),
           case when d.parcela_combinada is not null and s.saldo + coalesce(pg.valor, 0) > 0
                then least(d.parcela_combinada, s.saldo + coalesce(pg.valor, 0)) end,
           pg.valor
    from dividas d
    join vw_saldo_dividas s on s.id = d.id
    left join lateral (select sum(l.valor) as valor from lancamentos l, m
                       where l.divida_id = d.id and l.competencia = m.mes and l.status = 'efetivado') pg on true
    where d.casa_id = p_casa
    union all
    select 'metas', mt.id, mt.nome, null,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'meta' and o.meta_id = mt.id),
           null,
           (select sum(case when l.tipo = 'aporte_meta' then l.valor else -l.valor end) from lancamentos l, m
             where l.meta_id = mt.id and l.competencia = m.mes and l.status = 'efetivado')
    from metas mt where mt.casa_id = p_casa
    union all
    select 'livre', mb.usuario_id, pf.nome, null,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'livre' and o.membro_id = mb.usuario_id),
           null,
           (select sum(case when cd.tipo = 'livre' then l.valor else -l.valor end)
              from lancamentos l
              join contas co on co.id = l.conta_origem_id
              join contas cd on cd.id = l.conta_destino_id, m
             where l.casa_id = p_casa and l.competencia = m.mes and l.status = 'efetivado' and l.tipo = 'transferencia'
               and ((cd.tipo = 'livre' and co.tipo <> 'livre' and cd.titular_id = mb.usuario_id)
                 or (co.tipo = 'livre' and cd.tipo <> 'livre' and co.titular_id = mb.usuario_id)))
    from membros mb join perfis pf on pf.id = mb.usuario_id where mb.casa_id = p_casa
  ),
  p as (
    -- vale o digitado no Orçamento; sem ele, o padrão do bloco
    select l.*, coalesce(inf, pad) as plan from linhas l
  )
  select bloco, id, nome, essencial, inf, pad,
         coalesce(plan, 0)                                   as planejado,
         coalesce(real, 0)                                   as realizado,
         coalesce(plan, 0) - coalesce(real, 0)               as diferenca,
         round(100 * coalesce(real, 0) / nullif(plan, 0), 1) as pct,
         case
           when coalesce(plan, 0) = 0 then case when coalesce(real, 0) > 0 then 'sem_planejamento' else 'vazio' end
           when bloco in ('consumo', 'livre') then
             case when coalesce(real, 0) =  0          then 'pendente'
                  when coalesce(real, 0) >  plan       then 'estourado'
                  when coalesce(real, 0) =  plan       then 'no_limite'
                  when coalesce(real, 0) >= 0.8 * plan then 'atencao'
                  else 'ok' end
           else
             case when coalesce(real, 0) >= plan then 'atingido' else 'pendente' end
         end as situacao
  from p
  where coalesce(inf, pad, real) is not null
$function$;

create or replace function fn_gastos_mes(p_casa uuid, p_mes date)
 RETURNS TABLE(categoria_id uuid, categoria text, essencial boolean, planejado numeric, pago_conta numeric, cartao numeric, total numeric, diferenca numeric, pct numeric, situacao text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  with g as (
    select i.categoria_id,
           coalesce(sum(i.valor) filter (where i.origem = 'conta'), 0)  as via_conta,
           coalesce(sum(i.valor) filter (where i.origem = 'cartao'), 0) as via_cartao
    from vw_consumo_itens i
    where i.casa_id = p_casa and i.competencia = fn_mes(p_mes)
    group by i.categoria_id
  )
  select o.ref_id, o.nome, o.essencial, o.planejado,
         coalesce(g.via_conta, 0), coalesce(g.via_cartao, 0), o.realizado,
         o.diferenca, o.pct, o.situacao
  from fn_orcamento_mes(p_casa, p_mes) o
  left join g on g.categoria_id = o.ref_id
  where o.bloco = 'consumo'
  order by o.essencial desc, o.nome
$function$;

create or replace function fn_gastos_itens(p_casa uuid, p_mes date)
 RETURNS TABLE(categoria_id uuid, origem text, data date, descricao text, cartao text, parcela text, quem_usou text, cor text, valor numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public', 'pg_temp'
AS $function$
  select x.* from (
    select l.categoria_id, 'conta'::text, l.data, l.descricao, null::text, null::text, null::text, null::text, l.valor
    from lancamentos l
    join contas c on c.id = l.conta_origem_id
    where l.casa_id = p_casa and l.tipo = 'despesa' and l.status = 'efetivado' and c.tipo <> 'livre'
      and l.competencia = fn_mes(p_mes)
    union all
    select v.categoria_id, 'cartao', v.data_compra, v.descricao, v.cartao, v.parcela_texto, v.responsavel,
           v.cor_responsavel, v.valor
    from vw_parcelas v
    where v.casa_id = p_casa and v.competencia = fn_mes(p_mes)
  ) x
  order by 1, 3, 4
$function$;

drop function fn_previstos_mes(uuid, date);
drop function fn_previsto_grupo(uuid, date);
drop function fn_reajustar_previsto(uuid, date, numeric);
drop table previstos;               -- leva junto as travas, a política e a publicação do Realtime
drop function tg_previsto_conflito();
