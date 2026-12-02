-- =============================================================================
-- TxS Finances • Previstos (caixinhas) e parcelas já pagas antes do cadastro
--
-- 1) PREVISTOS: gasto previsto por mês numa categoria de despesa (ex.: Pets 500/mês).
--    Funciona como uma caixinha, sem rendimento:
--      • todo mês entra o valor previsto (ou o valor digitado no Orçamento daquele mês);
--      • cada gasto da categoria (conta ou cartão, no mês da fatura) sai da caixinha;
--      • o que sobra ACUMULA para o mês seguinte;
--      • se estourar, o excesso sai da sobra do mês e a caixinha recomeça do zero.
--    Previsto numa categoria principal cobre o grupo inteiro: as subcategorias entram nela
--    (nas telas e nos cálculos), sem reservar o mesmo dinheiro duas vezes.
--    O saldo da caixinha conta como planejado do mês (C16/C17): já sai da sobra planejada e
--    entra no "ainda falta sair".
-- 2) PARCELAS JÁ PAGAS: compra parcelada cadastrada no meio (ex.: 10x com 3 pagas antes do app).
--    Só as parcelas restantes (4/10 a 10/10) são criadas, cada uma na fatura certa.
-- =============================================================================

-- 1) Tabela ---------------------------------------------------------------------
create table previstos (
  id            uuid primary key default gen_random_uuid(),
  casa_id       uuid not null references casas (id) on delete cascade,
  categoria_id  uuid not null,
  valor         numeric(14,2) not null check (valor > 0),
  inicio_mes    date not null check (extract(day from inicio_mes) = 1),
  fim_mes       date check (extract(day from fim_mes) = 1),
  criado_em     timestamptz not null default now(),
  unique (casa_id, id),
  foreign key (casa_id, categoria_id) references categorias (casa_id, id),
  constraint ck_previsto_periodo check (fim_mes is null or fim_mes >= inicio_mes)
);
create index ix_previstos_categoria on previstos (casa_id, categoria_id);

alter table previstos enable row level security;
create policy membros_da_casa on previstos for all to authenticated
  using (eh_membro(casa_id)) with check (eh_membro(casa_id));
grant select, insert, update, delete on previstos to authenticated;

create trigger auditar after insert or update or delete on previstos
  for each row execute function tg_auditar();

-- Só categoria de despesa (mesma regra das compras e contas fixas)
create trigger previsto_categoria before insert or update of categoria_id on previstos
  for each row execute function tg_categoria_despesa();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.previstos;
  end if;
end $$;

-- 2) Regras: um previsto por categoria por mês; principal e subcategoria não têm os dois ao mesmo tempo
create or replace function tg_previsto_conflito() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if exists (
    select 1 from previstos p
    join categorias c  on c.id = p.categoria_id
    join categorias nc on nc.id = new.categoria_id
    where p.casa_id = new.casa_id and p.id <> new.id
      and (p.categoria_id = new.categoria_id or c.pai_id = new.categoria_id or nc.pai_id = p.categoria_id)
      and p.inicio_mes <= coalesce(new.fim_mes, 'infinity'::date)
      and new.inicio_mes <= coalesce(p.fim_mes, 'infinity'::date)
  ) then
    raise exception 'Já existe um previsto nessa categoria (ou na principal/subcategoria dela) nesse período.';
  end if;
  return new;
end $$;
create trigger previsto_conflito before insert or update of categoria_id, inicio_mes, fim_mes on previstos
  for each row execute function tg_previsto_conflito();
revoke execute on function tg_previsto_conflito() from public, anon, authenticated;

-- 3) Novo valor a partir de um mês (preserva o passado, como nas contas fixas)
create or replace function fn_reajustar_previsto(p_previsto uuid, p_mes date, p_valor numeric)
returns uuid
language plpgsql set search_path = public, pg_temp as $$
declare
  f      previstos%rowtype;
  v_mes  date := fn_mes(p_mes);
  v_novo uuid;
begin
  -- security invoker: o RLS garante que só a própria casa é encontrada
  select * into f from previstos where id = p_previsto;
  if not found then raise exception 'Previsto não encontrado.'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Informe um valor maior que zero.'; end if;
  if f.fim_mes is not null and v_mes > f.fim_mes then
    raise exception 'Este previsto já foi encerrado antes desse mês.';
  end if;
  if v_mes <= f.inicio_mes then
    update previstos set valor = p_valor where id = f.id;
    return f.id;
  end if;
  update previstos set fim_mes = (v_mes - interval '1 month')::date where id = f.id;
  insert into previstos (casa_id, categoria_id, valor, inicio_mes, fim_mes)
  values (f.casa_id, f.categoria_id, p_valor, v_mes, f.fim_mes)
  returning id into v_novo;
  return v_novo;
end $$;
revoke execute on function fn_reajustar_previsto(uuid, date, numeric) from public, anon;
grant  execute on function fn_reajustar_previsto(uuid, date, numeric) to authenticated;

-- 4) Grupo de cada categoria no mês: subcategoria cuja principal tem previsto entra na principal
create or replace function fn_previsto_grupo(p_casa uuid, p_mes date)
returns table (categoria_id uuid, grupo_id uuid)
language sql stable set search_path = public, pg_temp as $$
  select c.id,
         case when c.pai_id is not null and exists (
                select 1 from previstos p
                where p.casa_id = p_casa and p.categoria_id = c.pai_id
                  and p.inicio_mes <= fn_mes(p_mes) and (p.fim_mes is null or p.fim_mes >= fn_mes(p_mes)))
              then c.pai_id else c.id end
  from categorias c where c.casa_id = p_casa
$$;
revoke execute on function fn_previsto_grupo(uuid, date) from public, anon;
grant  execute on function fn_previsto_grupo(uuid, date) to authenticated;

-- 5) C23 • Caixinha de cada previsto no mês
--    aporte(m)  = valor digitado no Orçamento da categoria em m, senão o valor do previsto ativo em m
--    gasto(m)   = consumo (C11) da categoria + subcategorias, competência m (cartão = mês da fatura)
--    acumulado  = o que sobrou dos meses anteriores do mesmo período contínuo (nunca negativo)
--    disponível = acumulado + aporte · saldo = disponível − gasto · estourou = máx(0; gasto − disponível)
create or replace function fn_previstos_mes(p_casa uuid, p_mes date)
returns table (
  previsto_id uuid, categoria_id uuid, categoria text, valor_previsto numeric,
  aporte numeric, aporte_informado boolean, acumulado numeric, disponivel numeric,
  gasto numeric, saldo numeric, estourou numeric, pct numeric, situacao text,
  inicio_mes date, fim_mes date, inicio_caixinha date)
language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_mes    date := fn_mes(p_mes);
  r        record;
  v_inicio date;
  v_ant    date;
  m        date;
  v_carry  numeric;
  v_aporte numeric;
  v_inf    numeric;
  v_gasto  numeric;
begin
  for r in
    select p.*, c.nome from previstos p join categorias c on c.id = p.categoria_id
    where p.casa_id = p_casa and p.inicio_mes <= v_mes and (p.fim_mes is null or p.fim_mes >= v_mes)
  loop
    -- início do período contínuo (reajustes encerram uma versão e começam outra no mês seguinte)
    v_inicio := r.inicio_mes;
    loop
      select q.inicio_mes into v_ant from previstos q
      where q.casa_id = p_casa and q.categoria_id = r.categoria_id
        and q.fim_mes = (v_inicio - interval '1 month')::date;
      exit when not found;
      v_inicio := v_ant;
    end loop;

    v_carry := 0;
    m := v_inicio;
    loop
      select o.valor_planejado into v_inf from orcamento_itens o
      where o.casa_id = p_casa and o.competencia = m and o.alvo = 'categoria' and o.categoria_id = r.categoria_id;
      if not found then v_inf := null; end if;
      select coalesce(v_inf, q.valor) into v_aporte from previstos q
      where q.casa_id = p_casa and q.categoria_id = r.categoria_id
        and q.inicio_mes <= m and (q.fim_mes is null or q.fim_mes >= m);
      select coalesce(sum(i.valor), 0) into v_gasto
      from vw_consumo_itens i join categorias c on c.id = i.categoria_id
      where i.casa_id = p_casa and i.competencia = m and (c.id = r.categoria_id or c.pai_id = r.categoria_id);

      exit when m = v_mes;
      v_carry := greatest(0, v_carry + coalesce(v_aporte, 0) - v_gasto);
      m := (m + interval '1 month')::date;
    end loop;

    previsto_id      := r.id;
    categoria_id     := r.categoria_id;
    categoria        := r.nome;
    valor_previsto   := r.valor;
    aporte           := coalesce(v_aporte, 0);
    aporte_informado := v_inf is not null;
    acumulado        := v_carry;
    disponivel       := v_carry + coalesce(v_aporte, 0);
    gasto            := v_gasto;
    saldo            := disponivel - v_gasto;
    estourou         := greatest(0, v_gasto - disponivel);
    pct              := round(100 * v_gasto / nullif(disponivel, 0), 1);
    situacao         := case when v_gasto = 0 then 'pendente'
                             when v_gasto > disponivel then 'estourado'
                             when v_gasto = disponivel then 'no_limite'
                             when v_gasto >= 0.8 * disponivel then 'atencao'
                             else 'ok' end;
    inicio_mes       := r.inicio_mes;
    fim_mes          := r.fim_mes;
    inicio_caixinha  := v_inicio;
    return next;
  end loop;
end $$;
revoke execute on function fn_previstos_mes(uuid, date) from public, anon;
grant  execute on function fn_previstos_mes(uuid, date) to authenticated;

-- 6) C16 • Orçamento × realizado, agora com as caixinhas
--    Categoria com previsto: planejado = disponível da caixinha; realizado = gasto do grupo.
--    Subcategoria cuja principal tem previsto não aparece sozinha (está dentro da principal).
create or replace function fn_orcamento_mes(p_casa uuid, p_mes date)
returns table (
  bloco text, ref_id uuid, nome text, essencial boolean,
  planejado_informado numeric, planejado_padrao numeric, planejado numeric,
  realizado numeric, diferenca numeric, pct numeric, situacao text)
language sql stable as $$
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
                                             and l.natureza_receita <> 'fixa'), 0), 0))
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

-- 7) C22 • Gastos mensais: Pago (conta) e Cartão somados pelo grupo da caixinha
create or replace function fn_gastos_mes(p_casa uuid, p_mes date)
returns table (
  categoria_id uuid, categoria text, essencial boolean, planejado numeric,
  pago_conta numeric, cartao numeric, total numeric, diferenca numeric, pct numeric, situacao text)
language sql stable as $$
  with gr as (select * from fn_previsto_grupo(p_casa, p_mes)),
  g as (
    select gr.grupo_id,
           coalesce(sum(i.valor) filter (where i.origem = 'conta'), 0)  as via_conta,
           coalesce(sum(i.valor) filter (where i.origem = 'cartao'), 0) as via_cartao
    from vw_consumo_itens i join gr on gr.categoria_id = i.categoria_id
    where i.casa_id = p_casa and i.competencia = fn_mes(p_mes)
    group by gr.grupo_id
  )
  select o.ref_id, o.nome, o.essencial, o.planejado,
         coalesce(g.via_conta, 0), coalesce(g.via_cartao, 0), o.realizado,
         o.diferenca, o.pct, o.situacao
  from fn_orcamento_mes(p_casa, p_mes) o
  left join g on g.grupo_id = o.ref_id
  where o.bloco = 'consumo'
  order by o.essencial desc, o.nome
$$;

-- C22b • Detalhe: item de subcategoria dentro da caixinha da principal aparece na principal
create or replace function fn_gastos_itens(p_casa uuid, p_mes date)
returns table (
  categoria_id uuid, origem text, data date, descricao text, cartao text,
  parcela text, quem_usou text, cor text, valor numeric)
language sql stable as $$
  with gr as (select * from fn_previsto_grupo(p_casa, p_mes))
  select x.* from (
    select gr.grupo_id, 'conta'::text, l.data, l.descricao, null::text, null::text, null::text, null::text, l.valor
    from lancamentos l
    join contas c on c.id = l.conta_origem_id
    join gr on gr.categoria_id = l.categoria_id
    where l.casa_id = p_casa and l.tipo = 'despesa' and l.status = 'efetivado' and c.tipo <> 'livre'
      and l.competencia = fn_mes(p_mes)
    union all
    select gr.grupo_id, 'cartao', v.data_compra, v.descricao, v.cartao, v.parcela_texto, v.responsavel,
           v.cor_responsavel, v.valor
    from vw_parcelas v join gr on gr.categoria_id = v.categoria_id
    where v.casa_id = p_casa and v.competencia = fn_mes(p_mes)
  ) x
  order by 1, 3, 4
$$;

-- 8) Parcelas já pagas antes de cadastrar a compra -----------------------------
alter table compras_cartao add column parcelas_pagas_antes smallint not null default 0;
alter table compras_cartao add constraint ck_compra_pagas_antes
  check (parcelas_pagas_antes >= 0 and parcelas_pagas_antes < num_parcelas);

-- C04 • Cria só as parcelas que faltam; cada uma na fatura (1ª fatura + número − 1)
create or replace function tg_compra_parcelas() returns trigger
language plpgsql as $$
declare
  v_parcela numeric(14,2) := round(new.valor_total / new.num_parcelas, 2);
  i int;
begin
  delete from parcelas_cartao where compra_id = new.id;
  for i in (new.parcelas_pagas_antes + 1)..new.num_parcelas loop
    insert into parcelas_cartao (casa_id, compra_id, numero, valor, fatura_id)
    values (
      new.casa_id, new.id, i,
      case when i = new.num_parcelas then new.valor_total - v_parcela * (new.num_parcelas - 1) else v_parcela end,
      fn_garantir_fatura(new.cartao_id, (new.primeira_competencia + make_interval(months => i - 1))::date)
    );
  end loop;
  return null;
end $$;

drop trigger compra_parcelas on compras_cartao;
create trigger compra_parcelas
  after insert or update of cartao_id, valor_total, num_parcelas, primeira_competencia, parcelas_pagas_antes
  on compras_cartao for each row execute function tg_compra_parcelas();
