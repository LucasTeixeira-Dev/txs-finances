-- =============================================================================
-- Dívidas por acordo e parcelas (sem juros)
--
-- O que a pessoa sabe de uma dívida é o acordo: quanto ficou, em quantas parcelas,
-- de quanto, e quantas já pagou. Os juros (e o cálculo de prazo pela tabela Price)
-- saem: ninguém usava e confundiam.
--
--   valor_original        = valor do acordo (o nome da coluna fica, para não quebrar o histórico)
--   valor_antes_acordo    = quanto era antes do acordo (opcional, só para mostrar a economia)
--   num_parcelas          = em quantas parcelas (vazio = dívida sem parcelas)
--   parcela_combinada     = valor da parcela (existe se e só se houver número de parcelas)
--   parcelas_pagas_antes  = parcelas pagas antes da plataforma: abatem o saldo sem tirar
--                           dinheiro de conta nenhuma
-- =============================================================================

alter table public.dividas
  add column valor_antes_acordo   numeric(14,2) check (valor_antes_acordo > 0),
  add column num_parcelas         smallint check (num_parcelas between 1 and 600),
  add column parcelas_pagas_antes smallint not null default 0 check (parcelas_pagas_antes >= 0);

-- Dívidas que já têm parcela: o número de parcelas sai do acordo ÷ parcela
-- (1.000 ÷ 71,43 = 13,9997 → 14; 2.000 ÷ 200 = 10; 3.205 ÷ 500 = 6,41 → 7)
update public.dividas
   set num_parcelas = ceil(round(valor_original / parcela_combinada, 2))
 where parcela_combinada is not null;

alter table public.dividas
  add constraint ck_divida_parcelas check (
    (num_parcelas is null) = (parcela_combinada is null)
    and parcelas_pagas_antes <= coalesce(num_parcelas, 0)
  );

-- -----------------------------------------------------------------------------
-- C09 · saldo e parcelas (sem juros)
-- -----------------------------------------------------------------------------
drop view public.vw_saldo_dividas;
alter table public.dividas drop column taxa_juros_mensal;

create view public.vw_saldo_dividas with (security_invoker = true) as
with b as (
  select d.id, d.casa_id, d.credor, d.tipo_credor, d.descricao, d.valor_original, d.valor_antes_acordo,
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
         greatest(0, b.valor_original + b.acrescimos - b.abatimentos - b.pago_plataforma) as saldo,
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
select id, casa_id, credor, tipo_credor, descricao, valor_original, valor_antes_acordo,
       num_parcelas, parcela_combinada, parcelas_pagas_antes, dia_vencimento, prioridade,
       acrescimos, total_pago, saldo,
       saldo = 0 as quitada,
       round(100 * least(1, total_pago / nullif(valor_original + acrescimos, 0)), 1) as pct_quitado,
       parcelas_pagas,
       num_parcelas - parcelas_pagas as parcelas_faltam,
       -- próximo pagamento sugerido: a parcela, sem passar do saldo; a última fecha o saldo
       -- (1.000 em 3 de 333,33: a 3ª é 333,34, para não sobrar centavo)
       case when saldo = 0 or parcela_combinada is null then null
            when num_parcelas - parcelas_pagas = 1 then saldo
            else least(parcela_combinada, saldo) end as proxima_parcela,
       -- economia do acordo (só quando o valor de antes foi informado e é maior)
       case when valor_antes_acordo > valor_original then valor_antes_acordo - valor_original end as economia
from p;

grant select on public.vw_saldo_dividas to authenticated;
