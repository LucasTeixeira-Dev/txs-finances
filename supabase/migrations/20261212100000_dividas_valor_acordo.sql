-- =============================================================================
-- Dívidas: valor original obrigatório, valor do acordo opcional
--
-- O que todo mundo sabe de uma dívida é quanto ela era (valor original). O acordo
-- é opcional: quando existe, o saldo e as parcelas contam a partir dele.
--
--   valor_original  = quanto a dívida era (obrigatório)
--   valor_acordo    = quanto ficou depois de negociar (opcional); substitui o
--                     valor_antes_acordo, que guardava a informação ao contrário
--   economia        = original − acordo, só quando o acordo é menor
-- =============================================================================

alter table public.dividas
  add column valor_acordo numeric(14,2) check (valor_acordo > 0);

-- Quem já informou "antes do acordo": o que estava em valor_original era o acordo
update public.dividas
   set valor_acordo   = valor_original,
       valor_original = valor_antes_acordo
 where valor_antes_acordo is not null;

drop view public.vw_saldo_dividas;
alter table public.dividas drop column valor_antes_acordo;

-- -----------------------------------------------------------------------------
-- C09 · saldo e parcelas a partir do acordo (ou do original, sem acordo)
-- -----------------------------------------------------------------------------
create view public.vw_saldo_dividas with (security_invoker = true) as
with b as (
  select d.id, d.casa_id, d.credor, d.tipo_credor, d.descricao, d.valor_original, d.valor_acordo,
         coalesce(d.valor_acordo, d.valor_original) as valor_devido,
         d.data_inicio, d.num_parcelas, d.parcela_combinada, d.parcelas_pagas_antes, d.dia_vencimento,
         d.prioridade, d.criado_em,
         coalesce((select sum(m.valor) from movimentos_divida m
                    where m.divida_id = d.id and m.tipo in ('juros', 'acrescimo')), 0) as acrescimos,
         coalesce((select sum(m.valor) from movimentos_divida m
                    where m.divida_id = d.id and m.tipo in ('desconto', 'pagamento_anterior')), 0)
           + d.parcelas_pagas_antes * coalesce(d.parcela_combinada, 0) as abatimentos,
         coalesce((select sum(l.valor) from lancamentos l
                    where l.divida_id = d.id and l.status = 'efetivado'), 0) as pago_plataforma
  from dividas d
),
s as (
  select b.*,
         greatest(0, b.valor_devido + b.acrescimos - b.abatimentos - b.pago_plataforma) as saldo,
         b.abatimentos + b.pago_plataforma as total_pago
  from b
),
p as (
  select s.*,
         -- parcelas pagas: o que foi pago ÷ parcela (um pagamento que cobriu 4 parcelas conta 4); quitada = todas
         case when s.num_parcelas is null then null
              when s.saldo = 0 then s.num_parcelas
              else least(s.num_parcelas - 1, floor(s.total_pago / s.parcela_combinada))::int end as parcelas_pagas
  from s
)
select id, casa_id, credor, tipo_credor, descricao, valor_original, valor_acordo, valor_devido,
       num_parcelas, parcela_combinada, parcelas_pagas_antes, dia_vencimento, prioridade,
       acrescimos, total_pago, saldo,
       saldo = 0 as quitada,
       round(100 * least(1, total_pago / nullif(valor_devido + acrescimos, 0)), 1) as pct_quitado,
       parcelas_pagas,
       num_parcelas - parcelas_pagas as parcelas_faltam,
       -- próximo pagamento sugerido: a parcela, sem passar do saldo; a última fecha o saldo
       -- (1.000 em 3 de 333,33: a 3ª é 333,34, para não sobrar centavo)
       case when saldo = 0 or parcela_combinada is null then null
            when num_parcelas - parcelas_pagas = 1 then saldo
            else least(parcela_combinada, saldo) end as proxima_parcela,
       -- economia do acordo (só quando houve acordo e ele é menor que o original)
       case when valor_acordo < valor_original then valor_original - valor_acordo end as economia
from p;

grant select on public.vw_saldo_dividas to authenticated;
