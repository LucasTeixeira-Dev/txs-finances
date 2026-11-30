-- =============================================================================
-- TxS Finances • Migration 0001 • Modelo inicial + cálculos (MVP)          v0.5
-- Alvo: Supabase (PostgreSQL 15+). Testado em PostgreSQL 16.
--
-- Convenções
--   • Valores em BRL, numeric(14,2). Nunca float.
--   • lancamentos.valor é sempre POSITIVO; a direção vem das contas:
--       conta_destino_id = dinheiro ENTRANDO   ·   conta_origem_id = dinheiro SAINDO
--   • competencia = 1º dia do mês a que o valor pertence.
--   • Toda tabela de dados tem casa_id; RLS libera só membros da casa.
--   • FKs compostas (casa_id, id) impedem referenciar registro de outra casa.
--   • Nada é semeado: categorias, contas, cartões etc. são cadastrados pelo casal.
--     O banco só gera dados DERIVADOS (faturas e parcelas de uma compra).
--   • Numeração Cxx nos comentários = item da "Especificação de cálculos".
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Tipos
-- -----------------------------------------------------------------------------
create type papel_membro      as enum ('admin', 'membro');
create type tipo_conta        as enum ('corrente', 'poupanca', 'carteira', 'investimento', 'livre');
create type tipo_categoria    as enum ('receita', 'despesa');
create type tipo_lancamento   as enum (
  'receita',           -- salário, extra, rendimentos             (destino)
  'despesa',           -- Pix, débito, boleto, dinheiro            (origem)
  'transferencia',     -- entre contas da casa / dinheiro livre    (origem + destino)
  'pagamento_fatura',  -- paga fatura de cartão: NÃO é despesa     (origem + fatura)
  'pagamento_divida',  -- abate dívida: NÃO é despesa              (origem + dívida)
  'aporte_meta',       -- guarda dinheiro numa meta/reserva        (origem + meta)
  'resgate_meta'       -- retira dinheiro de uma meta/reserva      (destino + meta)
);
create type status_lancamento as enum ('previsto', 'efetivado', 'cancelado');
create type forma_pagamento   as enum ('conta', 'cartao');
create type natureza_recorrencia as enum ('fixa', 'variavel');      -- conta fixa (valor fixo) x conta mensal (valor muda)
create type natureza_receita  as enum ('fixa', 'variavel', 'avulsa'); -- fixa se repete; variável e avulsa são manuais
create type tipo_credor       as enum ('pessoa', 'governo', 'banco', 'empresa', 'outro');
create type tipo_mov_divida   as enum ('juros', 'acrescimo', 'desconto', 'pagamento_anterior');
create type alvo_orcamento    as enum ('categoria', 'divida', 'meta', 'livre');

-- -----------------------------------------------------------------------------
-- Utilitários de data (C01)
-- -----------------------------------------------------------------------------
create or replace function fn_mes(p_data date) returns date
language sql immutable as $$ select date_trunc('month', p_data)::date $$;

create or replace function fn_fim_mes(p_data date) returns date
language sql immutable as $$ select (date_trunc('month', p_data) + interval '1 month - 1 day')::date $$;

-- Dia p_dia dentro do mês de p_mes, limitado ao último dia (31 em fevereiro → 28/29)
create or replace function fn_dia_no_mes(p_mes date, p_dia int) returns date
language sql immutable as $$
  select make_date(extract(year from p_mes)::int, extract(month from p_mes)::int,
                   least(p_dia, extract(day from fn_fim_mes(p_mes))::int))
$$;

-- Quantidade de meses de p_de até p_ate (mesmo mês = 0)
create or replace function fn_meses_entre(p_de date, p_ate date) returns int
language sql immutable as $$
  select ((extract(year from p_ate) - extract(year from p_de)) * 12
        + (extract(month from p_ate) - extract(month from p_de)))::int
$$;

-- Data "de hoje" no fuso do Brasil (o servidor roda em UTC)
-- (app.hoje permite fixar a data em testes; via API o usuário não consegue alterar)
create or replace function fn_hoje() returns date
language sql stable as $$
  select coalesce(nullif(current_setting('app.hoje', true), '')::date,
                  (now() at time zone 'America/Sao_Paulo')::date)
$$;

-- -----------------------------------------------------------------------------
-- Casa, perfis e membros
-- -----------------------------------------------------------------------------
create table casas (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  criado_em  timestamptz not null default now()
);

create table perfis (
  id         uuid primary key references auth.users (id) on delete cascade,
  nome       text not null,
  criado_em  timestamptz not null default now()
);

create table membros (
  casa_id    uuid not null references casas (id) on delete cascade,
  usuario_id uuid not null references perfis (id) on delete cascade,
  papel      papel_membro not null default 'membro',
  cor        text not null check (cor ~ '^#[0-9A-Fa-f]{6}$'),  -- cor FIXA do usuário (usada nas compras de cartão)
  criado_em  timestamptz not null default now(),
  primary key (casa_id, usuario_id),
  unique (casa_id, cor)
);
create index on membros (usuario_id);

-- -----------------------------------------------------------------------------
-- Cadastros
-- -----------------------------------------------------------------------------
create table contas (
  id                 uuid primary key default gen_random_uuid(),
  casa_id            uuid not null references casas (id) on delete cascade,
  nome               text not null,
  tipo               tipo_conta not null,
  instituicao        text,
  titular_id         uuid,
  saldo_inicial      numeric(14,2) not null default 0,
  data_saldo_inicial date not null,          -- saldo_inicial = saldo no FIM deste dia
  ativa              boolean not null default true,
  criado_em          timestamptz not null default now(),
  unique (casa_id, id),
  unique (casa_id, nome),
  foreign key (casa_id, titular_id) references membros (casa_id, usuario_id),
  constraint ck_conta_livre_titular check (tipo <> 'livre' or titular_id is not null)
);

create table categorias (
  id         uuid primary key default gen_random_uuid(),
  casa_id    uuid not null references casas (id) on delete cascade,
  nome       text not null,
  tipo       tipo_categoria not null,
  essencial  boolean not null default false,
  pai_id     uuid,
  cor        text check (cor ~ '^#[0-9A-Fa-f]{6}$'),
  ativa      boolean not null default true,
  unique (casa_id, id),
  unique (casa_id, tipo, nome),
  foreign key (casa_id, pai_id) references categorias (casa_id, id)
);

create table cartoes (
  id                  uuid primary key default gen_random_uuid(),
  casa_id             uuid not null references casas (id) on delete cascade,
  nome                text not null,
  instituicao         text,
  titular_id          uuid,
  limite              numeric(14,2) check (limite >= 0),
  dia_fechamento      smallint not null check (dia_fechamento between 1 and 31),
  dia_vencimento      smallint not null check (dia_vencimento between 1 and 31),
  conta_pagamento_id  uuid,
  ativo               boolean not null default true,
  criado_em           timestamptz not null default now(),
  unique (casa_id, id),
  unique (casa_id, nome),
  foreign key (casa_id, titular_id)         references membros (casa_id, usuario_id),
  foreign key (casa_id, conta_pagamento_id) references contas (casa_id, id)
);

-- -----------------------------------------------------------------------------
-- Recorrências mensais (aparecem todo mês até serem removidas)
--   despesa + fixa     → aba Contas › Contas fixas   (valor fixo; botão Pagar)
--   despesa + variavel → aba Contas › Contas mensais (lembrete SEM valor; digita ao pagar)
--   receita + fixa     → aba Entrada mensal          (renda fixa; botão Receber)
--   Renda variável e avulsa NÃO são recorrências: são lançadas à mão.
-- Valem de inicio_mes em diante, todo mês, até serem removidas (fim_mes).
-- NÃO geram registros: aparecem no mês por cálculo (fn_recorrencias_mes).
-- Quando o casal paga/recebe, o lançamento (ou compra) aponta para a recorrência.
-- -----------------------------------------------------------------------------
create table recorrencias (
  id              uuid primary key default gen_random_uuid(),
  casa_id         uuid not null references casas (id) on delete cascade,
  descricao       text not null,
  tipo            tipo_categoria not null,
  natureza        natureza_recorrencia not null default 'fixa',
  categoria_id    uuid not null,
  valor_previsto  numeric(14,2) check (valor_previsto > 0),     -- obrigatório na fixa; vazio na variável
  dia_vencimento  smallint not null check (dia_vencimento between 1 and 31),
  forma           forma_pagamento not null default 'conta',
  conta_id        uuid,
  cartao_id       uuid,
  responsavel_id  uuid,                                        -- só para recorrência no cartão (quem usa)
  inicio_mes      date not null check (extract(day from inicio_mes) = 1),
  fim_mes         date check (extract(day from fim_mes) = 1),   -- preenchido ao "remover"
  criado_em       timestamptz not null default now(),
  unique (casa_id, id),
  foreign key (casa_id, categoria_id)   references categorias (casa_id, id),
  foreign key (casa_id, conta_id)       references contas (casa_id, id),
  foreign key (casa_id, cartao_id)      references cartoes (casa_id, id),
  foreign key (casa_id, responsavel_id) references membros (casa_id, usuario_id),
  constraint ck_recorrencia_forma check (
    (forma = 'conta'  and cartao_id is null) or
    (forma = 'cartao' and cartao_id is not null and tipo = 'despesa')),
  constraint ck_recorrencia_periodo check (fim_mes is null or fim_mes >= inicio_mes),
  constraint ck_recorrencia_responsavel check (responsavel_id is null or forma = 'cartao'),
  constraint ck_recorrencia_valor check ((natureza = 'fixa') = (valor_previsto is not null)),
  constraint ck_receita_so_fixa check (tipo = 'despesa' or natureza = 'fixa')
);

-- -----------------------------------------------------------------------------
-- Cartão: faturas, compras e parcelas
-- -----------------------------------------------------------------------------
create table faturas (
  id               uuid primary key default gen_random_uuid(),
  casa_id          uuid not null references casas (id) on delete cascade,
  cartao_id        uuid not null,
  competencia      date not null check (extract(day from competencia) = 1),  -- mês de VENCIMENTO
  data_fechamento  date not null,
  data_vencimento  date not null,
  valor_informado  numeric(14,2),  -- valor do app do banco; quando preenchido prevalece sobre o previsto
  criado_em        timestamptz not null default now(),
  unique (casa_id, id),
  unique (cartao_id, competencia),
  foreign key (casa_id, cartao_id) references cartoes (casa_id, id) on delete cascade
);

create table compras_cartao (
  id                    uuid primary key default gen_random_uuid(),
  casa_id               uuid not null references casas (id) on delete cascade,
  cartao_id             uuid not null,
  data_compra           date not null,
  descricao             text not null,
  categoria_id          uuid not null,
  valor_total           numeric(14,2) not null check (valor_total <> 0),  -- negativo = estorno/crédito
  num_parcelas          smallint not null default 1 check (num_parcelas between 1 and 60),
  primeira_competencia  date not null check (extract(day from primeira_competencia) = 1), -- calculada se vier nula
  responsavel_id        uuid not null default auth.uid(),   -- quem do casal usou o cartão (cor do usuário)
  recorrencia_id         uuid,
  recorrencia_mes        date check (extract(day from recorrencia_mes) = 1),
  registrado_por        uuid references perfis (id) default auth.uid(),
  criado_em             timestamptz not null default now(),
  unique (casa_id, id),
  foreign key (casa_id, cartao_id)      references cartoes (casa_id, id),
  foreign key (casa_id, categoria_id)   references categorias (casa_id, id),
  foreign key (casa_id, responsavel_id) references membros (casa_id, usuario_id),
  foreign key (casa_id, recorrencia_id)  references recorrencias (casa_id, id),
  constraint ck_compra_recorrencia check ((recorrencia_id is null) = (recorrencia_mes is null))
);
create index on compras_cartao (casa_id, data_compra);
create unique index ux_compra_recorrencia_mes on compras_cartao (recorrencia_id, recorrencia_mes) where recorrencia_id is not null;

-- Geradas a partir da compra (derivadas; não editar à mão)
create table parcelas_cartao (
  id         uuid primary key default gen_random_uuid(),
  casa_id    uuid not null references casas (id) on delete cascade,
  compra_id  uuid not null,
  numero     smallint not null,
  valor      numeric(14,2) not null,
  fatura_id  uuid not null,
  unique (compra_id, numero),
  foreign key (casa_id, compra_id) references compras_cartao (casa_id, id) on delete cascade,
  foreign key (casa_id, fatura_id) references faturas (casa_id, id)
);
create index on parcelas_cartao (fatura_id);

-- -----------------------------------------------------------------------------
-- Dívidas e metas
-- -----------------------------------------------------------------------------
create table dividas (
  id                  uuid primary key default gen_random_uuid(),
  casa_id             uuid not null references casas (id) on delete cascade,
  credor              text not null,
  tipo_credor         tipo_credor not null default 'outro',
  descricao           text,
  valor_original      numeric(14,2) not null check (valor_original > 0),
  data_inicio         date not null,
  taxa_juros_mensal   numeric(7,4) check (taxa_juros_mensal >= 0),  -- % a.m. (2,5 = 2,5%); null = sem juros / não informado
  parcela_combinada   numeric(14,2) check (parcela_combinada > 0),
  dia_vencimento      smallint check (dia_vencimento between 1 and 31),
  prioridade          smallint,
  criado_em           timestamptz not null default now(),
  unique (casa_id, id)
);

-- Tudo que muda o saldo da dívida EXCETO pagamentos pela plataforma
-- (esses são lançamentos pagamento_divida: fonte única de verdade).
create table movimentos_divida (
  id          uuid primary key default gen_random_uuid(),
  casa_id     uuid not null references casas (id) on delete cascade,
  divida_id   uuid not null,
  data        date not null,
  tipo        tipo_mov_divida not null,
  valor       numeric(14,2) not null check (valor > 0),
  observacao  text,
  criado_em   timestamptz not null default now(),
  foreign key (casa_id, divida_id) references dividas (casa_id, id) on delete cascade
);

create table metas (
  id                  uuid primary key default gen_random_uuid(),
  casa_id             uuid not null references casas (id) on delete cascade,
  nome                text not null,
  valor_alvo          numeric(14,2) check (valor_alvo > 0),
  data_alvo           date,
  conta_id            uuid,           -- onde o dinheiro fica guardado (opcional)
  saldo_inicial       numeric(14,2) not null default 0,
  reserva_emergencia  boolean not null default false,
  prioridade          smallint,
  concluida_em        date,
  criado_em           timestamptz not null default now(),
  unique (casa_id, id),
  unique (casa_id, nome),
  foreign key (casa_id, conta_id) references contas (casa_id, id)
);
create unique index ux_uma_reserva_por_casa on metas (casa_id) where reserva_emergencia;

-- -----------------------------------------------------------------------------
-- Lançamentos
-- -----------------------------------------------------------------------------
create table lancamentos (
  id                uuid primary key default gen_random_uuid(),
  casa_id           uuid not null references casas (id) on delete cascade,
  tipo              tipo_lancamento not null,
  status            status_lancamento not null default 'efetivado',
  descricao         text not null,
  valor             numeric(14,2) not null check (valor > 0),
  data              date not null,
  competencia       date not null check (extract(day from competencia) = 1),  -- default: mês de "data"
  conta_origem_id   uuid,
  conta_destino_id  uuid,
  categoria_id      uuid,
  fatura_id         uuid,
  divida_id         uuid,
  meta_id           uuid,
  recorrencia_id    uuid,
  natureza_receita  natureza_receita,          -- só em receita: fixa (vinda da Entrada mensal), variável ou avulsa
  registrado_por    uuid references perfis (id) default auth.uid(),
  observacao        text,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now(),

  foreign key (casa_id, conta_origem_id)  references contas (casa_id, id),
  foreign key (casa_id, conta_destino_id) references contas (casa_id, id),
  foreign key (casa_id, categoria_id)     references categorias (casa_id, id),
  foreign key (casa_id, fatura_id)        references faturas (casa_id, id),
  foreign key (casa_id, divida_id)        references dividas (casa_id, id),
  foreign key (casa_id, meta_id)          references metas (casa_id, id),
  foreign key (casa_id, recorrencia_id)   references recorrencias (casa_id, id),

  constraint ck_lancamento_por_tipo check (
    case tipo
      when 'receita'          then conta_destino_id is not null and conta_origem_id is null and categoria_id is not null
      when 'despesa'          then conta_origem_id is not null and conta_destino_id is null and categoria_id is not null
      when 'transferencia'    then conta_origem_id is not null and conta_destino_id is not null
                                   and conta_origem_id <> conta_destino_id and categoria_id is null
      when 'pagamento_fatura' then conta_origem_id is not null and fatura_id is not null and categoria_id is null
      when 'pagamento_divida' then conta_origem_id is not null and divida_id is not null and categoria_id is null
      when 'aporte_meta'      then conta_origem_id is not null and meta_id is not null and categoria_id is null
      when 'resgate_meta'     then conta_destino_id is not null and meta_id is not null and categoria_id is null
    end
  ),
  constraint ck_vinculos_exclusivos check (
    (fatura_id is null or tipo = 'pagamento_fatura') and
    (divida_id is null or tipo = 'pagamento_divida') and
    (meta_id   is null or tipo in ('aporte_meta', 'resgate_meta')) and
    (recorrencia_id is null or tipo in ('receita', 'despesa'))
  ),
  -- Receita sempre classificada; "fixa" só quando vem de uma entrada mensal (recorrência)
  constraint ck_natureza_receita check (
    (tipo = 'receita') = (natureza_receita is not null) and
    (tipo <> 'receita' or (natureza_receita = 'fixa') = (recorrencia_id is not null))
  )
);
create index on lancamentos (casa_id, competencia);
create index on lancamentos (casa_id, data);
create index on lancamentos (conta_origem_id);
create index on lancamentos (conta_destino_id);
create index on lancamentos (fatura_id) where fatura_id is not null;
create index on lancamentos (divida_id) where divida_id is not null;
-- Uma conta fixa só pode ser paga uma vez por mês
create unique index ux_lancamento_recorrencia_mes on lancamentos (recorrencia_id, competencia)
  where recorrencia_id is not null and status <> 'cancelado';

-- -----------------------------------------------------------------------------
-- Orçamento (planejado manual por mês)
-- -----------------------------------------------------------------------------
create table orcamento_itens (
  id               uuid primary key default gen_random_uuid(),
  casa_id          uuid not null references casas (id) on delete cascade,
  competencia      date not null check (extract(day from competencia) = 1),
  alvo             alvo_orcamento not null,
  categoria_id     uuid,
  divida_id        uuid,
  meta_id          uuid,
  membro_id        uuid,
  valor_planejado  numeric(14,2) not null check (valor_planejado >= 0),
  foreign key (casa_id, categoria_id) references categorias (casa_id, id),
  foreign key (casa_id, divida_id)    references dividas (casa_id, id),
  foreign key (casa_id, meta_id)      references metas (casa_id, id),
  foreign key (casa_id, membro_id)    references membros (casa_id, usuario_id),
  constraint ck_orcamento_alvo check (
    case alvo
      when 'categoria' then categoria_id is not null and divida_id is null and meta_id is null and membro_id is null
      when 'divida'    then divida_id is not null and categoria_id is null and meta_id is null and membro_id is null
      when 'meta'      then meta_id is not null and categoria_id is null and divida_id is null and membro_id is null
      when 'livre'     then membro_id is not null and categoria_id is null and divida_id is null and meta_id is null
    end
  ),
  unique nulls not distinct (casa_id, competencia, alvo, categoria_id, divida_id, meta_id, membro_id)
);

-- -----------------------------------------------------------------------------
-- Auditoria
-- -----------------------------------------------------------------------------
create table audit_log (
  id          bigint generated always as identity primary key,
  casa_id     uuid,
  tabela      text not null,
  registro_id text,
  acao        text not null,
  usuario_id  uuid default auth.uid(),
  em          timestamptz not null default now(),
  antes       jsonb,
  depois      jsonb
);
create index on audit_log (casa_id, em desc);

-- =============================================================================
-- Funções e triggers de dados derivados
-- =============================================================================

-- C02 • Mês de vencimento da fatura em que cai uma compra feita em p_data.
-- Compra no dia do fechamento (ou depois) entra no ciclo seguinte.
create or replace function fn_competencia_compra(p_cartao uuid, p_data date) returns date
language sql stable as $$
  with c as (select dia_fechamento, dia_vencimento from cartoes where id = p_cartao),
  f as (
    select c.*,
           (fn_mes(p_data) + case when extract(day from p_data) >= extract(day from fn_dia_no_mes(p_data, c.dia_fechamento))
                                  then interval '1 month' else interval '0' end)::date as mes_fechamento
    from c
  )
  select (mes_fechamento + case when dia_vencimento <= dia_fechamento then interval '1 month' else interval '0' end)::date
  from f
$$;

-- C03 • Garante a fatura (cartão, mês de vencimento) e devolve o id.
create or replace function fn_garantir_fatura(p_cartao uuid, p_competencia date) returns uuid
language plpgsql as $$
declare
  v_id uuid;
  c    cartoes%rowtype;
begin
  select id into v_id from faturas where cartao_id = p_cartao and competencia = p_competencia;
  if v_id is not null then return v_id; end if;

  select * into c from cartoes where id = p_cartao;
  insert into faturas (casa_id, cartao_id, competencia, data_fechamento, data_vencimento)
  values (
    c.casa_id, p_cartao, p_competencia,
    fn_dia_no_mes(case when c.dia_vencimento <= c.dia_fechamento
                       then (p_competencia - interval '1 month')::date else p_competencia end,
                  c.dia_fechamento),
    fn_dia_no_mes(p_competencia, c.dia_vencimento)
  )
  on conflict (cartao_id, competencia) do nothing
  returning id into v_id;

  if v_id is null then
    select id into v_id from faturas where cartao_id = p_cartao and competencia = p_competencia;
  end if;
  return v_id;
end $$;

create or replace function tg_compra_antes() returns trigger
language plpgsql as $$
begin
  if new.primeira_competencia is null
     or (tg_op = 'UPDATE' and (new.data_compra, new.cartao_id) is distinct from (old.data_compra, old.cartao_id)
         and new.primeira_competencia = old.primeira_competencia) then
    new.primeira_competencia := fn_competencia_compra(new.cartao_id, new.data_compra);
  end if;
  return new;
end $$;

-- C04 • Parcelas: valor/N arredondado; a última absorve a diferença.
create or replace function tg_compra_parcelas() returns trigger
language plpgsql as $$
declare
  v_parcela numeric(14,2) := round(new.valor_total / new.num_parcelas, 2);
  i int;
begin
  delete from parcelas_cartao where compra_id = new.id;
  for i in 1..new.num_parcelas loop
    insert into parcelas_cartao (casa_id, compra_id, numero, valor, fatura_id)
    values (
      new.casa_id, new.id, i,
      case when i = new.num_parcelas then new.valor_total - v_parcela * (new.num_parcelas - 1) else v_parcela end,
      fn_garantir_fatura(new.cartao_id, (new.primeira_competencia + make_interval(months => i - 1))::date)
    );
  end loop;
  return null;
end $$;

create trigger compra_antes before insert or update on compras_cartao
  for each row execute function tg_compra_antes();
create trigger compra_parcelas after insert or update of cartao_id, valor_total, num_parcelas, primeira_competencia
  on compras_cartao for each row execute function tg_compra_parcelas();

-- Lançamentos: competência padrão, timestamp e coerência de categoria
create or replace function tg_lancamento_antes() returns trigger
language plpgsql as $$
declare v_tipo_cat tipo_categoria;
begin
  if new.competencia is null then new.competencia := fn_mes(new.data); end if;
  if new.tipo = 'receita' and new.recorrencia_id is not null then new.natureza_receita := 'fixa'; end if;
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
create trigger lancamento_antes before insert or update on lancamentos
  for each row execute function tg_lancamento_antes();

-- Categoria da compra e da conta fixa precisa ser de despesa / do mesmo tipo
create or replace function tg_categoria_despesa() returns trigger
language plpgsql as $$
declare v_tipo tipo_categoria;
begin
  select tipo into v_tipo from categorias where id = new.categoria_id;
  if v_tipo::text <> coalesce(to_jsonb(new) ->> 'tipo', 'despesa') then
    raise exception 'Categoria de % não serve para este registro', v_tipo using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger compra_categoria before insert or update of categoria_id on compras_cartao
  for each row execute function tg_categoria_despesa();
create trigger recorrencia_categoria before insert or update of categoria_id, tipo on recorrencias
  for each row execute function tg_categoria_despesa();

-- Auditoria genérica
create or replace function tg_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_antes  jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_depois jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  insert into audit_log (casa_id, tabela, registro_id, acao, antes, depois)
  values (
    coalesce(v_depois ->> 'casa_id', v_antes ->> 'casa_id')::uuid,
    tg_table_name,
    coalesce(v_depois ->> 'id', v_antes ->> 'id', v_depois ->> 'usuario_id', v_antes ->> 'usuario_id'),
    tg_op, v_antes, v_depois
  );
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['contas', 'categorias', 'cartoes', 'recorrencias', 'faturas', 'compras_cartao', 'dividas',
                           'movimentos_divida', 'metas', 'lancamentos', 'orcamento_itens', 'membros']
  loop
    execute format('create trigger auditar after insert or update or delete on %I
                    for each row execute function tg_auditar()', t);
  end loop;
end $$;

-- =============================================================================
-- Segurança (RLS)
-- =============================================================================
create or replace function eh_membro(p_casa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where casa_id = p_casa and usuario_id = auth.uid())
$$;

create or replace function eh_admin(p_casa uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from membros where casa_id = p_casa and usuario_id = auth.uid() and papel = 'admin')
$$;

do $$
declare t text;
begin
  foreach t in array array['contas', 'categorias', 'cartoes', 'recorrencias', 'faturas', 'compras_cartao', 'parcelas_cartao',
                           'dividas', 'movimentos_divida', 'metas', 'lancamentos', 'orcamento_itens']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy membros_da_casa on %I for all to authenticated
                    using (eh_membro(casa_id)) with check (eh_membro(casa_id))', t);
  end loop;
end $$;

alter table casas enable row level security;
create policy ler_casa     on casas for select to authenticated using (eh_membro(id));
create policy alterar_casa on casas for update to authenticated using (eh_admin(id)) with check (eh_admin(id));

alter table membros enable row level security;
create policy ler_membros       on membros for select to authenticated using (eh_membro(casa_id));
create policy remover_membro    on membros for delete to authenticated using (eh_admin(casa_id));
-- Sem UPDATE pelo app: papel e cor são definidos na entrada e ficam fixos
revoke update on membros from authenticated;

alter table perfis enable row level security;
create policy ler_perfis on perfis for select to authenticated using (
  id = auth.uid() or exists (
    select 1 from membros m1 join membros m2 on m1.casa_id = m2.casa_id
    where m1.usuario_id = auth.uid() and m2.usuario_id = perfis.id)
);
create policy alterar_proprio_perfil on perfis for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

alter table audit_log enable row level security;
create policy ler_auditoria on audit_log for select to authenticated using (eh_membro(casa_id));

create or replace function fn_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, nome) values (new.id, coalesce(split_part(new.email, '@', 1), 'Usuário'))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function fn_novo_usuario();

-- Cria a casa e torna quem chamou admin. Não semeia nada.
create or replace function fn_criar_casa(p_nome text, p_cor text default '#2563EB') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_casa uuid;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  insert into casas (nome) values (p_nome) returning id into v_casa;
  insert into membros (casa_id, usuario_id, papel, cor) values (v_casa, auth.uid(), 'admin', p_cor);
  return v_casa;
end $$;

create or replace function fn_adicionar_membro(p_casa uuid, p_email text, p_cor text default '#DB2777') returns uuid
language plpgsql security definer set search_path = public as $$
declare v_usuario uuid;
begin
  if not eh_admin(p_casa) then raise exception 'Apenas admin pode adicionar membros'; end if;
  select id into v_usuario from auth.users where lower(email) = lower(p_email);
  if v_usuario is null then raise exception 'Usuário não encontrado. Peça para a pessoa criar a conta primeiro.'; end if;
  insert into membros (casa_id, usuario_id, cor) values (p_casa, v_usuario, p_cor) on conflict do nothing;
  return v_usuario;
end $$;

revoke execute on function fn_criar_casa(text, text), fn_adicionar_membro(uuid, text, text) from public, anon;
grant  execute on function fn_criar_casa(text, text), fn_adicionar_membro(uuid, text, text) to authenticated;

-- =============================================================================
-- CÁLCULOS • views (security_invoker: respeitam o RLS de quem consulta)
-- =============================================================================

-- C05 • Saldo de cada conta até hoje. Conta "livre" não tem saldo controlado (privada).
create view vw_saldo_contas with (security_invoker = true) as
select c.id, c.casa_id, c.nome, c.tipo, c.titular_id, c.ativa,
       case when c.tipo = 'livre' then null else
         c.saldo_inicial
         + coalesce(sum(l.valor) filter (where l.conta_destino_id = c.id), 0)
         - coalesce(sum(l.valor) filter (where l.conta_origem_id  = c.id), 0)
       end as saldo
from contas c
left join lancamentos l
  on l.status = 'efetivado' and l.data > c.data_saldo_inicial and l.data <= fn_hoje()
 and (l.conta_origem_id = c.id or l.conta_destino_id = c.id)
group by c.id;

-- C06 • Parcelas com "x/N", cartão, responsável e cor (lista do cartão)
create view vw_parcelas with (security_invoker = true) as
select p.id, p.casa_id, p.compra_id, p.numero, cc.num_parcelas,
       p.numero || '/' || cc.num_parcelas                      as parcela_texto,
       p.valor, cc.valor_total, cc.data_compra, cc.descricao,
       cc.categoria_id, cat.nome as categoria,
       cc.cartao_id, k.nome as cartao,
       f.id as fatura_id, f.competencia, f.data_vencimento,
       cc.responsavel_id, pf.nome as responsavel, m.cor as cor_responsavel,
       cc.num_parcelas - p.numero                              as parcelas_restantes_depois
from parcelas_cartao p
join compras_cartao cc on cc.id = p.compra_id
join faturas f         on f.id  = p.fatura_id
join cartoes k         on k.id  = cc.cartao_id
join categorias cat    on cat.id = cc.categoria_id
join membros m         on m.casa_id = cc.casa_id and m.usuario_id = cc.responsavel_id
join perfis pf         on pf.id = cc.responsavel_id;

-- C07 • Faturas: previsto x informado x pago, situação
create view vw_faturas with (security_invoker = true) as
with base as (
  select f.*, k.nome as cartao,
         coalesce((select sum(p.valor) from parcelas_cartao p where p.fatura_id = f.id), 0) as previsto,
         coalesce((select sum(l.valor) from lancamentos l
                   where l.fatura_id = f.id and l.status = 'efetivado'), 0)              as pago
  from faturas f join cartoes k on k.id = f.cartao_id
)
select b.*,
       coalesce(b.valor_informado, b.previsto)                         as valor,
       b.valor_informado - b.previsto                                  as diferenca_nao_lancada,  -- > 0: compras não lançadas
       greatest(0, coalesce(b.valor_informado, b.previsto) - b.pago)   as falta_pagar,
       greatest(0, b.pago - coalesce(b.valor_informado, b.previsto))   as pago_a_maior,
       case
         when coalesce(b.valor_informado, b.previsto) <= 0                  then 'sem_valor'
         when coalesce(b.valor_informado, b.previsto) - b.pago <= 0         then 'paga'
         when fn_hoje() < b.data_fechamento                                 then 'aberta'
         when fn_hoje() > b.data_vencimento                                 then 'vencida'
         when b.pago > 0                                                    then 'parcial'
         else 'fechada'
       end as situacao
from base b;

-- C08 • Limite do cartão: usado = tudo que ainda falta pagar nas faturas do cartão
create view vw_limite_cartoes with (security_invoker = true) as
select k.id, k.casa_id, k.nome, k.limite,
       coalesce(sum(f.falta_pagar), 0)                                   as usado,
       k.limite - coalesce(sum(f.falta_pagar), 0)                         as disponivel,
       round(100 * coalesce(sum(f.falta_pagar), 0) / nullif(k.limite, 0), 1) as pct_usado
from cartoes k
left join vw_faturas f on f.cartao_id = k.id
group by k.id;

-- C09 • Dívidas: saldo, % quitado, prazo sem e com juros
create view vw_saldo_dividas with (security_invoker = true) as
with b as (
  select d.*,
         coalesce((select sum(valor) from movimentos_divida m where m.divida_id = d.id and m.tipo in ('juros', 'acrescimo')), 0) as acrescimos,
         coalesce((select sum(valor) from movimentos_divida m where m.divida_id = d.id and m.tipo in ('desconto', 'pagamento_anterior')), 0) as abatimentos,
         coalesce((select sum(valor) from lancamentos l where l.divida_id = d.id and l.status = 'efetivado'), 0) as pago_plataforma,
         d.taxa_juros_mensal / 100.0 as i
  from dividas d
), s as (
  select b.*,
         greatest(0, valor_original + acrescimos - abatimentos - pago_plataforma) as saldo,
         abatimentos + pago_plataforma                                            as total_pago
  from b
)
select s.id, s.casa_id, s.credor, s.tipo_credor, s.descricao, s.valor_original, s.taxa_juros_mensal,
       s.parcela_combinada, s.prioridade, s.acrescimos, s.total_pago, s.saldo,
       (s.saldo = 0)                                                                  as quitada,
       round(100 * least(1, s.total_pago / nullif(s.valor_original + s.acrescimos, 0)), 1) as pct_quitado,
       round(s.saldo * coalesce(s.i, 0), 2)                                           as juros_mes_estimado,
       -- sem juros: ceil(saldo / parcela)
       case when s.parcela_combinada > 0 and s.saldo > 0 then ceil(s.saldo / s.parcela_combinada)::int end as meses_sem_juros,
       -- com juros (Price): n = -ln(1 - i·S/P) / ln(1+i); se P <= i·S a parcela não cobre os juros
       case when s.saldo = 0 then 0
            when s.parcela_combinada is null then null
            when coalesce(s.i, 0) = 0 then ceil(s.saldo / s.parcela_combinada)::int
            when s.parcela_combinada <= s.i * s.saldo then null
            else ceil(-ln(1 - s.i * s.saldo / s.parcela_combinada) / ln(1 + s.i))::int
       end as meses_com_juros,
       (s.i > 0 and s.parcela_combinada is not null and s.saldo > 0
        and s.parcela_combinada <= s.i * s.saldo)                                     as alerta_parcela_nao_cobre_juros
from s;

-- C10 • Metas: saldo, progresso e aporte mensal necessário
create view vw_saldo_metas with (security_invoker = true) as
with s as (
  select m.*,
         m.saldo_inicial
         + coalesce((select sum(valor) from lancamentos l where l.meta_id = m.id and l.status = 'efetivado' and l.tipo = 'aporte_meta'), 0)
         - coalesce((select sum(valor) from lancamentos l where l.meta_id = m.id and l.status = 'efetivado' and l.tipo = 'resgate_meta'), 0)
           as saldo,
         -- média de aportes líquidos dos 3 meses anteriores ao atual
         coalesce((select sum(case when l.tipo = 'aporte_meta' then l.valor else -l.valor end) from lancamentos l
                   where l.meta_id = m.id and l.status = 'efetivado'
                     and l.competencia >= (fn_mes(fn_hoje()) - interval '3 months')::date
                     and l.competencia <  fn_mes(fn_hoje())), 0) / 3.0 as media_aporte_3m
  from metas m
)
select s.id, s.casa_id, s.nome, s.reserva_emergencia, s.valor_alvo, s.data_alvo, s.saldo,
       greatest(0, s.valor_alvo - s.saldo)                                          as falta,
       round(100 * least(1, s.saldo / nullif(s.valor_alvo, 0)), 1)                  as pct,
       case when s.data_alvo is not null then greatest(1, fn_meses_entre(fn_hoje(), s.data_alvo) + 1) end as meses_restantes,
       case when s.data_alvo is not null and s.valor_alvo > s.saldo
            then ceil(100 * (s.valor_alvo - s.saldo) / greatest(1, fn_meses_entre(fn_hoje(), s.data_alvo) + 1)) / 100 end
                                                                                       as aporte_mensal_necessario,
       round(s.media_aporte_3m, 2)                                                  as media_aporte_3m,
       case when s.valor_alvo > s.saldo and s.media_aporte_3m > 0
            then (fn_mes(fn_hoje()) + make_interval(months => ceil((s.valor_alvo - s.saldo) / s.media_aporte_3m)::int))::date
       end                                                                           as previsao_conclusao
from s;

-- C11 • Itens de consumo: despesas pagas na conta + parcelas de cartão.
-- Competência do cartão = mês de vencimento da fatura. Conta "livre" fica fora.
-- Responsável (e cor) existe só nos itens de cartão.
create view vw_consumo_itens with (security_invoker = true) as
select l.casa_id, l.competencia, l.categoria_id, null::uuid as responsavel_id, 'conta'::text as origem,
       null::uuid as cartao_id, null::smallint as parcela, null::smallint as num_parcelas,
       l.id as lancamento_id, null::uuid as compra_id, l.descricao, l.valor
from lancamentos l join contas c on c.id = l.conta_origem_id
where l.tipo = 'despesa' and l.status = 'efetivado' and c.tipo <> 'livre'
union all
select p.casa_id, f.competencia, cc.categoria_id, cc.responsavel_id, 'cartao',
       cc.cartao_id, p.numero, cc.num_parcelas, null, cc.id, cc.descricao, p.valor
from parcelas_cartao p
join faturas f         on f.id  = p.fatura_id
join compras_cartao cc on cc.id = p.compra_id;

-- C12 • Consumo por categoria no mês
create view vw_gastos_categoria with (security_invoker = true) as
select i.casa_id, i.competencia, i.categoria_id, c.nome as categoria, c.essencial,
       sum(i.valor)                                               as valor,
       coalesce(sum(i.valor) filter (where origem = 'conta'), 0)  as via_conta,
       coalesce(sum(i.valor) filter (where origem = 'cartao'), 0) as via_cartao
from vw_consumo_itens i join categorias c on c.id = i.categoria_id
group by i.casa_id, i.competencia, i.categoria_id, c.nome, c.essencial;

-- C12b • Uso dos cartões por pessoa (cor fixa do usuário)
create view vw_cartao_pessoa with (security_invoker = true) as
select i.casa_id, i.competencia, i.cartao_id, k.nome as cartao, i.responsavel_id, pf.nome, m.cor,
       sum(i.valor) as valor, count(distinct i.compra_id) as compras
from vw_consumo_itens i
join cartoes k on k.id = i.cartao_id
join membros m on m.casa_id = i.casa_id and m.usuario_id = i.responsavel_id
join perfis pf on pf.id = i.responsavel_id
where i.origem = 'cartao'
group by i.casa_id, i.competencia, i.cartao_id, k.nome, i.responsavel_id, pf.nome, m.cor;

-- C13 • Fluxo de caixa realizado do mês (o que efetivamente entrou e saiu da conta)
create view vw_caixa_mensal with (security_invoker = true) as
with l as (
  select l.*, co.tipo as tipo_origem, cd.tipo as tipo_destino
  from lancamentos l
  left join contas co on co.id = l.conta_origem_id
  left join contas cd on cd.id = l.conta_destino_id
  where l.status = 'efetivado'
), x as (
  select casa_id, competencia,
         coalesce(sum(valor) filter (where tipo = 'receita' and tipo_destino <> 'livre'), 0)          as renda,
         coalesce(sum(valor) filter (where tipo = 'despesa' and tipo_origem <> 'livre'), 0)           as despesas_conta,
         coalesce(sum(valor) filter (where tipo = 'pagamento_fatura'), 0)                             as faturas_pagas,
         coalesce(sum(valor) filter (where tipo = 'pagamento_divida'), 0)                             as dividas_pagas,
         coalesce(sum(valor) filter (where tipo = 'aporte_meta'), 0)
       - coalesce(sum(valor) filter (where tipo = 'resgate_meta'), 0)                                 as guardado_metas,
         coalesce(sum(valor) filter (where tipo = 'transferencia' and tipo_destino = 'investimento' and tipo_origem <> 'investimento'), 0)
       - coalesce(sum(valor) filter (where tipo = 'transferencia' and tipo_origem = 'investimento' and tipo_destino <> 'investimento'), 0)
                                                                                                       as investido,
         coalesce(sum(valor) filter (where tipo = 'transferencia' and tipo_destino = 'livre' and tipo_origem <> 'livre'), 0)
       - coalesce(sum(valor) filter (where tipo = 'transferencia' and tipo_origem = 'livre' and tipo_destino <> 'livre'), 0)
                                                                                                       as dinheiro_livre
  from l group by casa_id, competencia
)
select x.*, renda - despesas_conta - faturas_pagas - dividas_pagas - guardado_metas - investido - dinheiro_livre as sobra
from x;

-- =============================================================================
-- CÁLCULOS • funções por mês / período (chamar via supabase.rpc)
-- =============================================================================

-- C14 • Recorrências do mês (Contas fixas e Entrada mensal): aparecem até serem removidas
create or replace function fn_recorrencias_mes(p_casa uuid, p_mes date)
returns table (
  recorrencia_id uuid, descricao text, tipo tipo_categoria, natureza natureza_recorrencia, categoria_id uuid,
  forma forma_pagamento, conta_id uuid, cartao_id uuid, responsavel_id uuid, valor_previsto numeric,
  ultimo_valor numeric, ultimo_mes date, valor_referencia numeric, vencimento date,
  valor_realizado numeric, diferenca numeric, situacao text)
language sql stable as $$
  select f.id, f.descricao, f.tipo, f.natureza, f.categoria_id, f.forma, f.conta_id, f.cartao_id, f.responsavel_id,
         f.valor_previsto,
         u.valor, u.mes,
         coalesce(f.valor_previsto, u.valor)            as valor_referencia,  -- conta mensal: último valor pago
         fn_dia_no_mes(fn_mes(p_mes), f.dia_vencimento) as vencimento,
         r.valor,
         r.valor - f.valor_previsto,
         case when r.valor is not null then case when f.tipo = 'receita' then 'recebida' else 'paga' end
              when fn_hoje() > fn_dia_no_mes(fn_mes(p_mes), f.dia_vencimento) then 'atrasada'
              else 'pendente' end
  from recorrencias f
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
$$;

-- C15 • Aba Entrada mensal: rendas fixas do mês + rendas variáveis e avulsas lançadas
create or replace function fn_entradas_mes(p_casa uuid, p_mes date)
returns table (
  natureza natureza_receita, recorrencia_id uuid, lancamento_id uuid, descricao text, categoria_id uuid,
  previsto numeric, recebido numeric, data date, situacao text)
language sql stable as $$
  select 'fixa'::natureza_receita, r.recorrencia_id, null::uuid, r.descricao, r.categoria_id,
         r.valor_previsto, r.valor_realizado, r.vencimento, r.situacao
  from fn_recorrencias_mes(p_casa, p_mes) r where r.tipo = 'receita'
  union all
  select l.natureza_receita, null, l.id, l.descricao, l.categoria_id, null, l.valor, l.data, 'recebida'
  from lancamentos l join contas cd on cd.id = l.conta_destino_id
  where l.casa_id = p_casa and l.tipo = 'receita' and l.status = 'efetivado' and l.recorrencia_id is null
    and l.competencia = fn_mes(p_mes) and cd.tipo <> 'livre'
$$;

-- C16 • Orçamento x realizado, linha a linha.
-- Planejado efetivo = valor digitado no orçamento; se não houver, o padrão do bloco:
--   receitas  → rendas fixas da categoria + rendas variáveis/avulsas JÁ LANÇADAS no mês
--               (renda variável não é prevista: entra no planejado quando é lançada)
--   consumo   → soma das contas fixas da categoria
--   dívida    → parcela combinada (limitada ao saldo)
create or replace function fn_orcamento_mes(p_casa uuid, p_mes date)
returns table (
  bloco text, ref_id uuid, nome text, essencial boolean,
  planejado_informado numeric, planejado_padrao numeric, planejado numeric,
  realizado numeric, diferenca numeric, pct numeric, situacao text)
language sql stable as $$
  with m as (select fn_mes(p_mes) as mes),
  rec as (select * from fn_recorrencias_mes(p_casa, p_mes)),
  linhas as (
    select case c.tipo when 'receita' then 'receitas' else 'consumo' end as bloco,
           c.id, c.nome, c.essencial,
           (select o.valor_planejado from orcamento_itens o, m
             where o.casa_id = p_casa and o.competencia = m.mes and o.alvo = 'categoria' and o.categoria_id = c.id) as inf,
           case c.tipo
             when 'despesa' then (select sum(f.valor_previsto) from rec f where f.categoria_id = c.id)
             else (select nullif(coalesce((select sum(f.valor_previsto) from rec f where f.categoria_id = c.id), 0)
                               + coalesce((select sum(l.valor) from lancamentos l join contas cd on cd.id = l.conta_destino_id, m
                                           where l.casa_id = p_casa and l.competencia = m.mes and l.status = 'efetivado'
                                             and l.tipo = 'receita' and l.categoria_id = c.id and cd.tipo <> 'livre'
                                             and l.natureza_receita <> 'fixa'), 0), 0))
           end as pad,
           case c.tipo
             when 'despesa' then (select sum(i.valor) from vw_consumo_itens i, m
                                   where i.casa_id = p_casa and i.competencia = m.mes and i.categoria_id = c.id)
             else (select sum(l.valor) from lancamentos l join contas cd on cd.id = l.conta_destino_id, m
                    where l.casa_id = p_casa and l.competencia = m.mes and l.status = 'efetivado'
                      and l.tipo = 'receita' and l.categoria_id = c.id and cd.tipo <> 'livre')
           end as real
    from categorias c where c.casa_id = p_casa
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
  )
  select bloco, id, nome, essencial, inf, pad,
         coalesce(inf, pad, 0)                               as planejado,
         coalesce(real, 0)                                   as realizado,
         coalesce(inf, pad, 0) - coalesce(real, 0)           as diferenca,
         round(100 * coalesce(real, 0) / nullif(coalesce(inf, pad), 0), 1) as pct,
         case
           when coalesce(inf, pad, 0) = 0 then case when coalesce(real, 0) > 0 then 'sem_planejamento' else 'vazio' end
           when bloco in ('consumo', 'livre') then
             case when coalesce(real, 0) =  0                        then 'pendente'
                  when coalesce(real, 0) >  coalesce(inf, pad)       then 'estourado'
                  when coalesce(real, 0) =  coalesce(inf, pad)       then 'no_limite'
                  when coalesce(real, 0) >= 0.8 * coalesce(inf, pad) then 'atencao'
                  else 'ok' end
           else
             case when coalesce(real, 0) >= coalesce(inf, pad) then 'atingido' else 'pendente' end
         end as situacao
  from linhas
  where coalesce(inf, pad, real) is not null
$$;

-- C22 • Aba Gastos mensais: despesas da casa por categoria
-- Pago (conta) = soma dos lançamentos; Cartão = parcelas das faturas que vencem no mês.
create or replace function fn_gastos_mes(p_casa uuid, p_mes date)
returns table (
  categoria_id uuid, categoria text, essencial boolean, planejado numeric,
  pago_conta numeric, cartao numeric, total numeric, diferenca numeric, pct numeric, situacao text)
language sql stable as $$
  select o.ref_id, o.nome, o.essencial, o.planejado,
         coalesce(g.via_conta, 0), coalesce(g.via_cartao, 0), o.realizado,
         o.diferenca, o.pct, o.situacao
  from fn_orcamento_mes(p_casa, p_mes) o
  left join vw_gastos_categoria g
    on g.casa_id = p_casa and g.competencia = fn_mes(p_mes) and g.categoria_id = o.ref_id
  where o.bloco = 'consumo'
  order by o.essencial desc, o.nome
$$;

-- C22b • Detalhe de cada categoria (os itens que formam o Pago e o Cartão)
create or replace function fn_gastos_itens(p_casa uuid, p_mes date)
returns table (
  categoria_id uuid, origem text, data date, descricao text, cartao text,
  parcela text, quem_usou text, cor text, valor numeric)
language sql stable as $$
  select l.categoria_id, 'conta', l.data, l.descricao, null, null, null, null, l.valor
  from lancamentos l join contas c on c.id = l.conta_origem_id
  where l.casa_id = p_casa and l.tipo = 'despesa' and l.status = 'efetivado' and c.tipo <> 'livre'
    and l.competencia = fn_mes(p_mes)
  union all
  select v.categoria_id, 'cartao', v.data_compra, v.descricao, v.cartao, v.parcela_texto, v.responsavel,
         v.cor_responsavel, v.valor
  from vw_parcelas v
  where v.casa_id = p_casa and v.competencia = fn_mes(p_mes)
  order by 1, 3, 4
$$;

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
language sql stable as $$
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
                coalesce(sum(valor_previsto) filter (where tipo = 'despesa' and natureza = 'fixa' and valor_realizado is null), 0) as fx_pend,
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

-- C18 • Indicadores do mês
create or replace function fn_indicadores(p_casa uuid, p_mes date)
returns table (
  competencia date, renda numeric, consumo numeric, sobra numeric,
  taxa_poupanca numeric, taxa_amortizacao numeric,
  comprometimento_credito numeric, alerta_credito boolean, comprometimento_fixas numeric,
  consumo_essencial numeric, consumo_nao_essencial numeric, pct_essencial numeric,
  media_essencial_3m numeric, reserva_saldo numeric, reserva_meses numeric,
  renda_var_pct numeric, consumo_var_pct numeric, sobra_var_pct numeric)
language sql stable as $$
  with a as (select * from fn_resumo_mes(p_casa, p_mes)),
       p as (select * from fn_resumo_mes(p_casa, (fn_mes(p_mes) - interval '1 month')::date)),
       e as (select coalesce(sum(valor) filter (where essencial), 0) as ess,
                    coalesce(sum(valor) filter (where not essencial), 0) as nao
             from vw_gastos_categoria where casa_id = p_casa and competencia = fn_mes(p_mes)),
       e3 as (select sum(valor) filter (where essencial) / nullif(count(distinct competencia), 0) as media
              from vw_gastos_categoria
              where casa_id = p_casa
                and competencia >= (fn_mes(p_mes) - interval '3 months')::date
                and competencia <  fn_mes(p_mes)),
       r as (select saldo from vw_saldo_metas where casa_id = p_casa and reserva_emergencia)
  select a.competencia, a.renda, a.consumo, a.sobra,
         round(100 * (a.guardado_metas + a.investido) / nullif(a.renda, 0), 1),
         round(100 * a.dividas_pagas / nullif(a.renda, 0), 1),
         round(100 * (a.faturas_do_mes + a.dividas_pagas) / nullif(a.renda, 0), 1),
         (a.faturas_do_mes + a.dividas_pagas) > 0.30 * a.renda and a.renda > 0,
         round(100 * a.fixas_previstas / nullif(a.renda, 0), 1),
         e.ess, e.nao, round(100 * e.ess / nullif(e.ess + e.nao, 0), 1),
         round(e3.media, 2), (select saldo from r),
         round((select saldo from r) / nullif(e3.media, 0), 1),
         round(100 * (a.renda   - p.renda)   / nullif(p.renda, 0), 1),
         round(100 * (a.consumo - p.consumo) / nullif(p.consumo, 0), 1),
         round(100 * (a.sobra   - p.sobra)   / nullif(abs(p.sobra), 0), 1)
  from a, p, e, e3
$$;

-- C19 • Posição atual: patrimônio líquido e quanto dá para gastar até o fim do mês
-- "Disponível" considera só dinheiro líquido do dia a dia (corrente, poupança, carteira).
create or replace function fn_posicao(p_casa uuid)
returns table (
  saldo_contas numeric, saldo_investimentos numeric, saldo_metas numeric, faturas_em_aberto numeric, dividas numeric,
  patrimonio_liquido numeric, saldo_liquido numeric, metas_no_liquido numeric,
  faturas_vencendo_mes numeric, fixas_pendentes_mes numeric, dividas_planejadas_pendentes numeric,
  metas_planejadas_pendentes numeric, livre_planejado_pendente numeric, disponivel_para_gastar numeric)
language sql stable as $$
  with sc as (select coalesce(sum(saldo), 0) as v from vw_saldo_contas where casa_id = p_casa and ativa and tipo <> 'livre'),
       si as (select coalesce(sum(saldo), 0) as v from vw_saldo_contas where casa_id = p_casa and ativa and tipo = 'investimento'),
       sl as (select coalesce(sum(saldo), 0) as v from vw_saldo_contas
              where casa_id = p_casa and ativa and tipo in ('corrente', 'poupanca', 'carteira')),
       sm as (select coalesce(sum(saldo), 0) as v from vw_saldo_metas where casa_id = p_casa),
       sml as (select coalesce(sum(s.saldo), 0) as v from vw_saldo_metas s
               join metas m on m.id = s.id left join contas c on c.id = m.conta_id
               where s.casa_id = p_casa and (c.id is null or c.tipo in ('corrente', 'poupanca', 'carteira'))),
       fa as (select coalesce(sum(falta_pagar), 0) as v from vw_faturas where casa_id = p_casa),
       fv as (select coalesce(sum(falta_pagar), 0) as v from vw_faturas
              where casa_id = p_casa and data_vencimento <= fn_fim_mes(fn_hoje())),
       dv as (select coalesce(sum(saldo), 0) as v from vw_saldo_dividas where casa_id = p_casa),
       fx as (select coalesce(sum(valor_referencia), 0) as v from fn_recorrencias_mes(p_casa, fn_hoje())
              where tipo = 'despesa' and forma = 'conta' and valor_realizado is null),  -- fixas + mensais (último valor)
       om as (select bloco, sum(greatest(0, planejado - realizado)) as v
              from fn_orcamento_mes(p_casa, fn_hoje()) where bloco in ('dividas', 'metas', 'livre') group by bloco)
  select sc.v, si.v, sm.v, fa.v, dv.v,
         sc.v - fa.v - dv.v,
         sl.v, sml.v,
         fv.v, fx.v,
         coalesce((select v from om where bloco = 'dividas'), 0),
         coalesce((select v from om where bloco = 'metas'), 0),
         coalesce((select v from om where bloco = 'livre'), 0),
         sl.v - sml.v - fv.v - fx.v
           - coalesce((select v from om where bloco = 'dividas'), 0)
           - coalesce((select v from om where bloco = 'metas'), 0)
           - coalesce((select v from om where bloco = 'livre'), 0)
  from sc, si, sl, sm, sml, fa, fv, dv, fx
$$;

-- =============================================================================
-- EXPORTAÇÃO (aba Exportar) • mesmos números do painel, por período de meses
-- =============================================================================

-- C20 • Resumo de cada mês do período + linha TOTAL (competencia nula)
create or replace function fn_resumo_periodo(p_casa uuid, p_de date, p_ate date)
returns table (
  competencia date, renda numeric, consumo numeric, consumo_conta numeric, consumo_cartao numeric,
  dividas_pagas numeric, guardado_metas numeric, investido numeric, dinheiro_livre numeric, sobra numeric,
  faturas_do_mes numeric, sobra_caixa numeric)
language sql stable as $$
  with meses as (
    select g::date as mes from generate_series(fn_mes(p_de), fn_mes(p_ate), interval '1 month') g
  ), r as (
    select x.* from meses, lateral fn_resumo_mes(p_casa, meses.mes) x
  )
  select competencia, renda, consumo, consumo_conta, consumo_cartao, dividas_pagas, guardado_metas,
         investido, dinheiro_livre, sobra, faturas_do_mes, sobra_caixa
  from r
  union all
  select null, sum(renda), sum(consumo), sum(consumo_conta), sum(consumo_cartao), sum(dividas_pagas),
         sum(guardado_metas), sum(investido), sum(dinheiro_livre), sum(sobra), sum(faturas_do_mes), sum(sobra_caixa)
  from r
  order by competencia nulls last
$$;

-- C21 • Movimentos do período, classificados por grupo (filtros da aba Exportar):
--   entrada · saida (conta + parcelas de cartão) · divida · investimento · livre · pagamento_fatura
-- valor: positivo = no sentido do grupo; negativo = estorno/resgate/devolução
create or replace function fn_movimentos_periodo(p_casa uuid, p_de date, p_ate date)
returns table (
  grupo text, competencia date, data date, descricao text, categoria text,
  conta text, cartao text, parcela text, responsavel text, cor text, valor numeric)
language sql stable as $$
  with l as (
    select l.*, co.nome as n_origem, co.tipo as t_origem, cd.nome as n_destino, cd.tipo as t_destino,
           cat.nome as n_categoria
    from lancamentos l
    left join contas co      on co.id  = l.conta_origem_id
    left join contas cd      on cd.id  = l.conta_destino_id
    left join categorias cat on cat.id = l.categoria_id
    where l.casa_id = p_casa and l.status = 'efetivado'
      and l.competencia between fn_mes(p_de) and fn_mes(p_ate)
  )
  select * from (
    select 'entrada', competencia, data, descricao, n_categoria, n_destino, null::text, null::text, null::text, null::text, valor
    from l where tipo = 'receita' and t_destino <> 'livre'
    union all
    select 'saida', competencia, data, descricao, n_categoria, n_origem, null, null, null, null, valor
    from l where tipo = 'despesa' and t_origem <> 'livre'
    union all
    select 'saida', v.competencia, v.data_compra, v.descricao, v.categoria, null, v.cartao, v.parcela_texto,
           v.responsavel, v.cor_responsavel, v.valor
    from vw_parcelas v
    where v.casa_id = p_casa and v.competencia between fn_mes(p_de) and fn_mes(p_ate)
    union all
    select 'divida', l.competencia, l.data, l.descricao || ' · ' || d.credor, null, l.n_origem, null, null, null, null, l.valor
    from l join dividas d on d.id = l.divida_id where l.tipo = 'pagamento_divida'
    union all
    select 'investimento', l.competencia, l.data, l.descricao || ' · ' || mt.nome, null,
           coalesce(l.n_origem, l.n_destino), null, null, null, null,
           case when l.tipo = 'aporte_meta' then l.valor else -l.valor end
    from l join metas mt on mt.id = l.meta_id where l.tipo in ('aporte_meta', 'resgate_meta')
    union all
    select 'investimento', competencia, data, descricao, null,
           case when t_destino = 'investimento' then n_destino else n_origem end, null, null, null, null,
           case when t_destino = 'investimento' then valor else -valor end
    from l where tipo = 'transferencia'
      and (t_destino = 'investimento') <> (t_origem = 'investimento')
    union all
    select 'livre', competencia, data, descricao, null,
           case when t_destino = 'livre' then n_destino else n_origem end, null, null, null, null,
           case when t_destino = 'livre' then valor else -valor end
    from l where tipo = 'transferencia' and (t_destino = 'livre') <> (t_origem = 'livre')
    union all
    select 'pagamento_fatura', l.competencia, l.data, l.descricao, null, l.n_origem, k.nome, null, null, null, l.valor
    from l join faturas f on f.id = l.fatura_id join cartoes k on k.id = f.cartao_id where l.tipo = 'pagamento_fatura'
  ) x
  order by 2, 3, 1
$$;

revoke execute on function fn_recorrencias_mes(uuid, date), fn_entradas_mes(uuid, date), fn_orcamento_mes(uuid, date),
                           fn_gastos_mes(uuid, date), fn_gastos_itens(uuid, date),
                           fn_resumo_mes(uuid, date), fn_indicadores(uuid, date), fn_posicao(uuid),
                           fn_resumo_periodo(uuid, date, date), fn_movimentos_periodo(uuid, date, date) from anon;
