-- =============================================================================
-- Confirmar pagamentos ("Para confirmar"): Não foi cobrada este mês e Lembrar amanhã
--
-- ajustes_mes guarda, por conta a pagar (recorrência) ou dívida e mês:
--   nao_cobrada  a conta/parcela não veio naquele mês: sai do planejado, das pendências
--                e do disponível (C14, C16, C17, C19). Pagar mesmo assim continua valendo.
--   lembrar_em   o aviso some até esse dia ("Lembrar amanhã"); só o app usa, não muda cálculo.
-- =============================================================================

create table public.ajustes_mes (
  id             uuid primary key default gen_random_uuid(),
  casa_id        uuid not null references public.casas(id) on delete cascade,
  recorrencia_id uuid,
  divida_id      uuid,
  competencia    date not null check (extract(day from competencia) = 1),
  nao_cobrada    boolean not null default false,
  lembrar_em     date,
  criado_em      timestamptz not null default now(),
  foreign key (casa_id, recorrencia_id) references public.recorrencias(casa_id, id) on delete cascade,
  foreign key (casa_id, divida_id) references public.dividas(casa_id, id) on delete cascade,
  constraint ck_ajuste_alvo check (num_nonnulls(recorrencia_id, divida_id) = 1),
  unique (recorrencia_id, competencia),
  unique (divida_id, competencia)
);

-- índices das FKs compostas (a regra "toda FK tem índice" é verificada nos testes)
create index ix_ajustes_mes_recorrencia on public.ajustes_mes (casa_id, recorrencia_id);
create index ix_ajustes_mes_divida on public.ajustes_mes (casa_id, divida_id);

alter table public.ajustes_mes enable row level security;
create policy membros_da_casa on public.ajustes_mes for all to authenticated
  using (eh_membro(casa_id)) with check (eh_membro(casa_id));
grant select, insert, update, delete on public.ajustes_mes to authenticated;

-- A tela do outro membro atualiza sozinha (tempo-real.tsx)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.ajustes_mes;
  end if;
end $$;

-- Só conta a pagar: renda não "deixa de ser cobrada"
create or replace function public.tg_ajuste_mes()
returns trigger
language plpgsql
set search_path to 'public', 'pg_temp'
as $$
begin
  if new.recorrencia_id is not null
     and (select tipo from recorrencias where id = new.recorrencia_id) <> 'despesa' then
    raise exception 'Só contas a pagar podem ser marcadas como não cobradas ou adiadas.';
  end if;
  return new;
end $$;

create trigger ajuste_mes before insert or update on public.ajustes_mes
  for each row execute function public.tg_ajuste_mes();

-- -----------------------------------------------------------------------------
-- C14 · situação "nao_cobrada" (sem pagamento e marcada no mês): referência nula
-- -----------------------------------------------------------------------------
create or replace function public.fn_recorrencias_mes(p_casa uuid, p_mes date)
 returns table(recorrencia_id uuid, descricao text, tipo tipo_categoria, natureza natureza_recorrencia, categoria_id uuid, forma forma_pagamento, conta_id uuid, cartao_id uuid, responsavel_id uuid, valor_previsto numeric, ultimo_valor numeric, ultimo_mes date, valor_referencia numeric, vencimento date, valor_realizado numeric, diferenca numeric, situacao text)
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
  select f.id, f.descricao, f.tipo, f.natureza, f.categoria_id, f.forma, f.conta_id, f.cartao_id, f.responsavel_id,
         f.valor_previsto,
         u.valor, u.mes,
         -- não cobrada (e não paga): não entra em estimativa nenhuma
         case when r.valor is null and a.nao_cobrada then null
              else coalesce(f.valor_previsto, u.valor) end   as valor_referencia,  -- variável sem planejado: último valor pago
         fn_dia_no_mes(fn_mes(p_mes), f.dia_vencimento) as vencimento,
         r.valor,
         r.valor - f.valor_previsto,
         case when r.valor is not null then case when f.tipo = 'receita' then 'recebida' else 'paga' end
              when a.nao_cobrada then 'nao_cobrada'
              when fn_hoje() > fn_dia_no_mes(fn_mes(p_mes), f.dia_vencimento) then 'atrasada'
              else 'pendente' end
  from recorrencias f
  left join ajustes_mes a on a.recorrencia_id = f.id and a.competencia = fn_mes(p_mes) and a.nao_cobrada
  left join lateral (
    select sum(v) as valor from (
      select l.valor as v from lancamentos l
      where l.recorrencia_id = f.id and l.competencia = fn_mes(p_mes) and l.status = 'efetivado'
      union all
      select c.valor_total from compras_cartao c
      where c.recorrencia_id = f.id and c.recorrencia_mes = fn_mes(p_mes)
    ) x having count(*) > 0
  ) r on true
  left join lateral (
    select y.mes, sum(y.v) as valor from (
      select l.competencia as mes, l.valor as v from lancamentos l
      where l.recorrencia_id = f.id and l.competencia < fn_mes(p_mes) and l.status = 'efetivado'
      union all
      select c.recorrencia_mes, c.valor_total from compras_cartao c
      where c.recorrencia_id = f.id and c.recorrencia_mes < fn_mes(p_mes)
    ) y group by y.mes order by y.mes desc limit 1
  ) u on true
  where f.casa_id = p_casa
    and f.inicio_mes <= fn_mes(p_mes)
    and (f.fim_mes is null or f.fim_mes >= fn_mes(p_mes))
$function$;

-- -----------------------------------------------------------------------------
-- C16 · planejado: conta não cobrada sai do padrão da categoria; parcela de dívida
-- não cobrada sai do bloco Dívidas (inclusive o valor digitado no Planejamento)
-- -----------------------------------------------------------------------------
create or replace function public.fn_orcamento_mes(p_casa uuid, p_mes date)
 returns table(bloco text, ref_id uuid, nome text, essencial boolean, planejado_informado numeric, planejado_padrao numeric, planejado numeric, realizado numeric, diferenca numeric, pct numeric, situacao text)
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
  with m as (select fn_mes(p_mes) as mes),
  rec as (select * from fn_recorrencias_mes(p_casa, p_mes) where situacao <> 'nao_cobrada'),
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
           case when aj.id is null then
             (select o.valor_planejado from orcamento_itens o, m
               where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'divida' and o.divida_id = d.id) end,
           case when aj.id is null and d.parcela_combinada is not null and s.saldo + coalesce(pg.valor, 0) > 0
                then least(d.parcela_combinada, s.saldo + coalesce(pg.valor, 0)) end,
           pg.valor
    from dividas d
    join vw_saldo_dividas s on s.id = d.id
    left join ajustes_mes aj on aj.divida_id = d.id and aj.competencia = fn_mes(p_mes) and aj.nao_cobrada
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

-- -----------------------------------------------------------------------------
-- C17 · resumo: conta não cobrada fora das previstas e das pendentes
-- -----------------------------------------------------------------------------
create or replace function public.fn_resumo_mes(p_casa uuid, p_mes date)
 returns table(competencia date, renda_planejada numeric, consumo_planejado numeric, dividas_planejadas numeric, metas_planejadas numeric, livre_planejado numeric, sobra_planejada numeric, renda numeric, consumo numeric, consumo_conta numeric, consumo_cartao numeric, dividas_pagas numeric, guardado_metas numeric, investido numeric, dinheiro_livre numeric, sobra numeric, faturas_do_mes numeric, faturas_pagas numeric, faturas_falta_pagar numeric, sobra_caixa numeric, fixas_previstas numeric, fixas_pendentes numeric, contas_mensais_pendentes integer, contas_mensais_estimado numeric, entradas_previstas numeric, entradas_pendentes numeric, renda_fixa numeric, renda_variavel numeric, renda_avulsa numeric, falta_sair_mes numeric)
 language sql
 stable
 set search_path to 'public', 'pg_temp'
as $function$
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
         from fn_recorrencias_mes(p_casa, p_mes) where situacao <> 'nao_cobrada'),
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
$function$;

-- C19 (fn_posicao) não muda: soma valor_referencia, que já vem nulo na conta não cobrada,
-- e as dívidas planejadas vêm de fn_orcamento_mes.
