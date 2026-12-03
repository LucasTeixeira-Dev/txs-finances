-- C05 • O saldo inicial passa a ser o saldo no COMEÇO do dia informado: tudo o que for lançado a partir
-- desse dia (inclusive) mexe no saldo na hora. Antes era o saldo no fim do dia, e um lançamento com a
-- mesma data do saldo inicial não mudava o saldo. Lançamento agendado (data futura) continua fora até a data chegar.

create or replace view vw_saldo_contas with (security_invoker = true) as
select c.id, c.casa_id, c.nome, c.tipo, c.titular_id, c.ativa,
       case when c.tipo = 'livre' then null else
         c.saldo_inicial
         + coalesce(sum(l.valor) filter (where l.conta_destino_id = c.id), 0)
         - coalesce(sum(l.valor) filter (where l.conta_origem_id  = c.id), 0)
       end as saldo
from contas c
left join lancamentos l
  on l.status = 'efetivado' and l.data >= c.data_saldo_inicial and l.data <= fn_hoje()
 and (l.conta_origem_id = c.id or l.conta_destino_id = c.id)
group by c.id;

comment on column contas.data_saldo_inicial is
  'saldo_inicial = saldo no COMEÇO deste dia; lançamentos a partir dele (inclusive) entram no saldo';
