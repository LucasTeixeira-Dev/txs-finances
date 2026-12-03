-- =============================================================================
-- TxS Finances • Contas a pagar e a receber (2/2)
-- 1) Recorrência: fixa e avulsa têm valor; variável não. A avulsa vale num mês só (fim = início).
--    A renda (receita) agora também pode ser variável ou avulsa.
-- 2) Lançamento de receita vindo de uma renda a receber herda o tipo da renda (fixa, variável, avulsa).
--    "fixa" continua só para o que veio de uma renda fixa cadastrada.
-- 3) C15/C16: a renda planejada conta o valor das rendas fixas e avulsas; a variável só conta depois
--    que entra (prudência: renda que muda não é contada antes de cair).
-- 4) Mensagem do "novo valor a partir de" para avulsa e variável.
-- Nenhum dado existente muda: tudo o que já existe é fixa ou conta variável e continua válido.
-- =============================================================================

alter table recorrencias drop constraint ck_recorrencia_valor;
alter table recorrencias add constraint ck_recorrencia_valor
  check ((natureza in ('fixa', 'avulsa')) = (valor_previsto is not null));
alter table recorrencias drop constraint ck_receita_so_fixa;
alter table recorrencias add constraint ck_recorrencia_avulsa
  check (natureza <> 'avulsa' or fim_mes = inicio_mes);

alter table lancamentos drop constraint ck_natureza_receita;
alter table lancamentos add constraint ck_natureza_receita check (
  (tipo = 'receita') = (natureza_receita is not null) and
  (tipo <> 'receita' or recorrencia_id is not null or natureza_receita <> 'fixa'));

create or replace function tg_lancamento_antes() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_tipo_cat tipo_categoria;
begin
  if new.competencia is null then new.competencia := fn_mes(new.data); end if;
  -- Receita que veio de uma renda a receber: o tipo da renda (fixa, variável ou avulsa) vem do cadastro
  if new.tipo = 'receita' and new.recorrencia_id is not null then
    new.natureza_receita := (select r.natureza::text::natureza_receita from recorrencias r where r.id = new.recorrencia_id);
  end if;
  new.atualizado_em := now();
  if new.categoria_id is not null then
    select tipo into v_tipo_cat from categorias where id = new.categoria_id;
    if v_tipo_cat::text <> new.tipo::text then
      raise exception 'Categoria de % não pode ser usada num lançamento de %', v_tipo_cat, new.tipo
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

-- C15 • Rendas do mês: o tipo vem do cadastro da renda
create or replace function fn_entradas_mes(p_casa uuid, p_mes date)
returns table (
  natureza natureza_receita, recorrencia_id uuid, lancamento_id uuid, descricao text, categoria_id uuid,
  previsto numeric, recebido numeric, data date, situacao text)
language sql stable set search_path = public, pg_temp as $$
  select r.natureza::text::natureza_receita, r.recorrencia_id, null::uuid, r.descricao, r.categoria_id,
         r.valor_previsto, r.valor_realizado, r.vencimento, r.situacao
  from fn_recorrencias_mes(p_casa, p_mes) r where r.tipo = 'receita'
  union all
  select l.natureza_receita, null, l.id, l.descricao, l.categoria_id, null, l.valor, l.data, 'recebida'
  from lancamentos l join contas cd on cd.id = l.conta_destino_id
  where l.casa_id = p_casa and l.tipo = 'receita' and l.status = 'efetivado' and l.recorrencia_id is null
    and l.competencia = fn_mes(p_mes) and cd.tipo <> 'livre'
$$;

create or replace function fn_orcamento_mes(p_casa uuid, p_mes date)
returns table (
  bloco text, ref_id uuid, nome text, essencial boolean,
  planejado_informado numeric, planejado_padrao numeric, planejado numeric,
  realizado numeric, diferenca numeric, pct numeric, situacao text)
language sql stable set search_path = public, pg_temp as $$
  with m as (select fn_mes(p_mes) as mes),
  rec as (select * from fn_recorrencias_mes(p_casa, p_mes)),
  prev as (select * from fn_previstos_mes(p_casa, p_mes)),
  linhas as (
    select case c.tipo when 'receita' then 'receitas' else 'consumo' end as bloco,
           c.id, c.nome, c.essencial,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'categoria' and o.categoria_id = c.id) as inf,
           case
             when pv.categoria_id is not null then pv.disponivel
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
             when pv.categoria_id is not null then nullif(pv.gasto, 0)
             when c.tipo = 'despesa' then (select sum(i.valor) from vw_consumo_itens i, m
                                   where i.casa_id = p_casa and i.competencia = m.mes and i.categoria_id = c.id)
             else (select sum(l.valor) from lancamentos l join contas cd on cd.id = l.conta_destino_id, m
                    where l.casa_id = p_casa and l.competencia = m.mes and l.status = 'efetivado'
                      and l.tipo = 'receita' and l.categoria_id = c.id and cd.tipo <> 'livre')
           end as real,
           pv.categoria_id is not null as caixinha
    from categorias c
    left join prev pv on pv.categoria_id = c.id
    where c.casa_id = p_casa
      and not exists (select 1 from prev px where px.categoria_id = c.pai_id)
    union all
    select 'dividas', d.id, d.credor, null,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'divida' and o.divida_id = d.id),
           case when d.parcela_combinada is not null and s.saldo + coalesce(pg.valor, 0) > 0
                then least(d.parcela_combinada, s.saldo + coalesce(pg.valor, 0)) end,
           pg.valor, false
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
             where l.meta_id = mt.id and l.competencia = m.mes and l.status = 'efetivado'),
           false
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
                 or (co.tipo = 'livre' and cd.tipo <> 'livre' and co.titular_id = mb.usuario_id))),
           false
    from membros mb join perfis pf on pf.id = mb.usuario_id where mb.casa_id = p_casa
  ),
  p as (
    -- na caixinha, o digitado no Orçamento é o aporte do mês (já somado em pad); fora dela, vale o digitado
    select l.*, case when caixinha then pad else coalesce(inf, pad) end as plan from linhas l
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
$$;

create or replace function fn_reajustar_recorrencia(p_recorrencia uuid, p_mes date, p_valor numeric)
returns uuid
language plpgsql set search_path = public, pg_temp as $$
declare
  f      recorrencias%rowtype;
  v_mes  date := fn_mes(p_mes);
  v_nova uuid;
begin
  -- security invoker: o RLS garante que só a própria casa é encontrada
  select * into f from recorrencias where id = p_recorrencia;
  if not found then
    raise exception 'Conta não encontrada.';
  end if;
  if f.natureza <> 'fixa' then
    raise exception 'Só contas e rendas fixas mudam de valor a partir de um mês. Na avulsa, edite o valor; na variável, o valor é digitado ao pagar ou receber.';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'Informe um valor maior que zero.';
  end if;
  if f.fim_mes is not null and v_mes > f.fim_mes then
    raise exception 'Esta conta já foi removida antes desse mês.';
  end if;

  -- A partir do primeiro mês: não há passado a preservar, então só troca o valor
  if v_mes <= f.inicio_mes then
    update recorrencias set valor_previsto = p_valor where id = f.id;
    return f.id;
  end if;

  -- Encerra a versão atual no mês anterior (tg_recorrencia_periodo barra se já houver pagamento depois)
  update recorrencias set fim_mes = (v_mes - interval '1 month')::date where id = f.id;
  insert into recorrencias (casa_id, descricao, tipo, natureza, categoria_id, valor_previsto, dia_vencimento,
                            forma, conta_id, cartao_id, responsavel_id, inicio_mes, fim_mes)
  values (f.casa_id, f.descricao, f.tipo, f.natureza, f.categoria_id, p_valor, f.dia_vencimento,
          f.forma, f.conta_id, f.cartao_id, f.responsavel_id, v_mes, f.fim_mes)
  returning id into v_nova;
  return v_nova;
end $$;
