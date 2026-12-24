begin;

-- Central de crescimento da NexaWi: só o painel administrativo interno usa estas estruturas,
-- sempre pelo servidor (service_role). Nada aqui altera dados das clínicas.

-- 1. Leads: nova etapa "teste", próxima ação e motivo da perda.
alter table public.clinica_marketing_leads
  drop constraint if exists clinica_marketing_leads_status_check;
alter table public.clinica_marketing_leads
  add constraint clinica_marketing_leads_status_check
  check (status in ('novo','contatado','qualificado','teste','convertido','perdido'));

alter table public.clinica_marketing_leads
  add column if not exists proxima_acao_em timestamptz,
  add column if not exists proxima_acao text,
  add column if not exists primeiro_contato_em timestamptz,
  add column if not exists ultimo_contato_em timestamptz,
  add column if not exists convertido_em timestamptz,
  add column if not exists motivo_perda text;

create index if not exists clinica_marketing_leads_proxima_acao_idx
  on public.clinica_marketing_leads (proxima_acao_em) where proxima_acao_em is not null;
create index if not exists clinica_marketing_leads_created_idx
  on public.clinica_marketing_leads (created_at desc);

-- 2. Histórico do atendimento comercial.
create table if not exists public.clinica_marketing_lead_historico (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.clinica_marketing_leads(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','etapa','contato','nota','agenda','cadastro','pagamento','retorno')),
  descricao text not null check (char_length(descricao) between 1 and 1000),
  autor text,
  created_at timestamptz not null default now()
);
create index if not exists clinica_marketing_lead_historico_lead_idx
  on public.clinica_marketing_lead_historico (lead_id, created_at desc);

-- 3. Investimento em anúncios, por dia e campanha.
create table if not exists public.clinica_marketing_investimentos (
  id uuid primary key default gen_random_uuid(),
  dia date not null,
  canal text not null check (char_length(canal) between 1 and 60),
  campanha text not null default '' check (char_length(campanha) <= 160),
  valor numeric(12,2) not null check (valor >= 0),
  cliques integer check (cliques is null or cliques >= 0),
  impressoes integer check (impressoes is null or impressoes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (dia, canal, campanha)
);

alter table public.clinica_marketing_lead_historico enable row level security;
alter table public.clinica_marketing_investimentos enable row level security;
revoke all on public.clinica_marketing_lead_historico from public, anon, authenticated;
revoke all on public.clinica_marketing_investimentos from public, anon, authenticated;
grant select, insert, update, delete on public.clinica_marketing_lead_historico to service_role;
grant select, insert, update, delete on public.clinica_marketing_investimentos to service_role;

-- 4. Clínicas que contam nos números do negócio (fora demo e acesso interno).
create or replace function public.admin_is_real_clinic(p_slug text, p_metadata jsonb, p_mode text)
returns boolean language sql immutable set search_path = '' as $$
  select coalesce(p_slug, '') <> 'demo-nexawi-clinicas'
    and coalesce(p_metadata->>'demo', 'false') <> 'true'
    and coalesce(p_metadata->>'demo_account', 'false') <> 'true'
    and coalesce(p_mode, '') <> 'internal_full_access';
$$;

-- 5. Funil e evolução diária, contados no banco para não perder linhas com volume alto.
create or replace function public.admin_growth_report(p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
with ev as (
  select coalesce(e.session_id, e.id::text) as sessao, e.event_name, e.created_at
  from public.clinica_marketing_eventos e
  where e.created_at >= p_from and e.created_at < p_to
), leads as (
  select l.id, l.status, l.created_at, l.primeiro_contato_em
  from public.clinica_marketing_leads l
  where l.created_at >= p_from and l.created_at < p_to
), clin as (
  select c.id, c.created_at from public.clinicas c
  where c.created_at >= p_from and c.created_at < p_to
    and public.admin_is_real_clinic(c.slug, c.metadata, c.plan_entitlements_mode)
), primeiro as (
  select b.clinica_id, min(b.pago_em) as pago_em
  from public.asaas_cobrancas b
  join public.clinicas c on c.id = b.clinica_id
  where b.status in ('pago','CONFIRMED','RECEIVED','RECEIVED_IN_CASH') and b.pago_em is not null
    and public.admin_is_real_clinic(c.slug, c.metadata, c.plan_entitlements_mode)
  group by b.clinica_id
), receita as (
  select b.pago_em, b.valor from public.asaas_cobrancas b
  join public.clinicas c on c.id = b.clinica_id
  where b.status in ('pago','CONFIRMED','RECEIVED','RECEIVED_IN_CASH')
    and b.pago_em >= p_from and b.pago_em < p_to
    and public.admin_is_real_clinic(c.slug, c.metadata, c.plan_entitlements_mode)
), dias as (
  select d::date as dia from generate_series(
    (p_from at time zone 'America/Bahia')::date,
    ((p_to - interval '1 microsecond') at time zone 'America/Bahia')::date, interval '1 day') d
)
select jsonb_build_object(
  'visitantes', (select count(distinct sessao) from ev where event_name = 'landing_view'),
  'demo', (select count(distinct sessao) from ev where event_name = 'demo_access'),
  'whatsapp', (select count(distinct sessao) from ev where event_name = 'whatsapp_click'),
  'formulario', (select count(distinct sessao) from ev where event_name = 'lead_form_start'),
  'leads', (select count(*) from leads),
  'atendidos', (select count(*) from leads where primeiro_contato_em is not null),
  'resposta_minutos', (select percentile_cont(0.5) within group (order by extract(epoch from primeiro_contato_em - created_at) / 60)
     from leads where primeiro_contato_em is not null),
  'clinicas', (select count(*) from clin),
  'pagantes', (select count(*) from primeiro where pago_em >= p_from and pago_em < p_to),
  'receita', (select coalesce(sum(valor), 0) from receita),
  'investimento', (select coalesce(sum(i.valor), 0) from public.clinica_marketing_investimentos i
     where i.dia >= (p_from at time zone 'America/Bahia')::date and i.dia <= ((p_to - interval '1 microsecond') at time zone 'America/Bahia')::date),
  'diario', (select coalesce(jsonb_agg(jsonb_build_object(
      'dia', d.dia,
      'visitantes', (select count(distinct sessao) from ev where event_name = 'landing_view' and (created_at at time zone 'America/Bahia')::date = d.dia),
      'leads', (select count(*) from leads where (created_at at time zone 'America/Bahia')::date = d.dia),
      'clinicas', (select count(*) from clin where (created_at at time zone 'America/Bahia')::date = d.dia)
    ) order by d.dia), '[]'::jsonb) from dias d)
);
$$;

-- 6. Resultado por origem, campanha e anúncio.
create or replace function public.admin_campaign_report(p_from timestamptz, p_to timestamptz)
returns table (canal text, campanha text, anuncio text, visitantes bigint, leads bigint, clinicas bigint, pagantes bigint, receita numeric)
language sql stable security definer set search_path = '' as $$
with linhas as (
  select coalesce(nullif(e.utm_source, ''), 'direto') canal, coalesce(e.utm_campaign, '') campanha, coalesce(e.utm_content, '') anuncio,
    count(distinct coalesce(e.session_id, e.id::text)) visitantes, 0::bigint leads, 0::bigint clinicas, 0::bigint pagantes, 0::numeric receita
  from public.clinica_marketing_eventos e
  where e.event_name = 'landing_view' and e.created_at >= p_from and e.created_at < p_to group by 1, 2, 3
  union all
  select coalesce(nullif(l.utm_source, ''), 'direto'), coalesce(l.utm_campaign, ''), coalesce(l.utm_content, ''), 0, count(*), 0, 0, 0
  from public.clinica_marketing_leads l where l.created_at >= p_from and l.created_at < p_to group by 1, 2, 3
  union all
  select coalesce(nullif(a.utm_source, ''), 'direto'), coalesce(a.utm_campaign, ''), coalesce(a.utm_content, ''), 0, 0,
    count(*), count(*) filter (where p.total > 0), coalesce(sum(p.total), 0)
  from public.clinicas c
  left join public.saas_marketing_attribution a on a.clinica_id = c.id
  left join lateral (select sum(b.valor) total from public.asaas_cobrancas b
    where b.clinica_id = c.id and b.status in ('pago','CONFIRMED','RECEIVED','RECEIVED_IN_CASH')) p on true
  where c.created_at >= p_from and c.created_at < p_to
    and public.admin_is_real_clinic(c.slug, c.metadata, c.plan_entitlements_mode)
  group by 1, 2, 3
)
select l.canal, l.campanha, l.anuncio, sum(l.visitantes)::bigint, sum(l.leads)::bigint, sum(l.clinicas)::bigint, sum(l.pagantes)::bigint, sum(l.receita)
from linhas l group by 1, 2, 3
order by 8 desc, 5 desc, 4 desc limit 1000;
$$;

-- 7. Assinaturas da NexaWi: receita mensal, testes e atrasos.
create or replace function public.admin_subscription_snapshot()
returns jsonb language sql stable security definer set search_path = '' as $$
with c as (
  select c.id, c.plano, c.status, c.assinatura_status, c.trial_ends_at, c.bloqueada_em, c.plan_entitlements_mode, coalesce(p.preco_mensal, 0) preco
  from public.clinicas c left join public.planos_sistema p on p.slug = c.plano
  where public.admin_is_real_clinic(c.slug, c.metadata, c.plan_entitlements_mode)
), pag as (
  select * from c where status = 'ativa' and assinatura_status = 'ativa' and coalesce(plan_entitlements_mode, 'catalog_v1') = 'catalog_v1'
), pagos as (
  select b.clinica_id, b.valor, b.pago_em from public.asaas_cobrancas b join c on c.id = b.clinica_id
  where b.status in ('pago','CONFIRMED','RECEIVED','RECEIVED_IN_CASH') and b.pago_em is not null
), meses as (
  select generate_series(date_trunc('month', now() at time zone 'America/Bahia') - interval '5 months',
    date_trunc('month', now() at time zone 'America/Bahia'), interval '1 month') mes
)
select jsonb_build_object(
  'total', (select count(*) from c),
  'pagantes', (select count(*) from pag),
  'mrr', (select coalesce(sum(preco), 0) from pag),
  'por_plano', (select coalesce(jsonb_agg(x order by x.mrr desc), '[]'::jsonb) from (select plano, count(*) clinicas, sum(preco) mrr from pag group by plano) x),
  'testes', (select count(*) from c where status = 'trial' and trial_ends_at > now() and coalesce(plan_entitlements_mode, 'catalog_v1') = 'catalog_v1'),
  'testes_vencidos', (select count(*) from c where status = 'trial' and (trial_ends_at is null or trial_ends_at <= now()) and coalesce(plan_entitlements_mode, 'catalog_v1') = 'catalog_v1'),
  'atrasadas', (select count(*) from c where status = 'inadimplente' or assinatura_status = 'atrasada'),
  'mrr_em_risco', (select coalesce(sum(preco), 0) from c where status = 'inadimplente' or assinatura_status = 'atrasada'),
  'cortesias', (select count(*) from c where assinatura_status = 'isenta' or plan_entitlements_mode = 'unlimited_lifetime'),
  'canceladas_30d', (select count(*) from c where (status = 'cancelada' or assinatura_status = 'cancelada') and bloqueada_em >= now() - interval '30 days'
     and exists (select 1 from pagos where pagos.clinica_id = c.id)),
  'ja_pagaram', (select count(distinct clinica_id) from pagos),
  'mensal', (select jsonb_agg(jsonb_build_object('mes', to_char(m.mes, 'YYYY-MM'),
      'receita', (select coalesce(sum(valor), 0) from pagos where date_trunc('month', pago_em at time zone 'America/Bahia') = m.mes),
      'novas', (select count(*) from (select clinica_id, min(pago_em) p from pagos group by 1) f where date_trunc('month', f.p at time zone 'America/Bahia') = m.mes)
    ) order by m.mes) from meses m)
);
$$;

-- 8. Uso e ativação por clínica, para saber quem precisa de ajuda antes do fim do teste.
create or replace function public.admin_clinic_health(p_ids uuid[])
returns table (clinica_id uuid, usuarios bigint, profissionais bigint, procedimentos bigint, clientes bigint, agendamentos bigint, agendamentos_mes bigint, ultimo_uso timestamptz, ultimo_acesso timestamptz, total_pago numeric)
language sql stable security definer set search_path = '' as $$
select c.id,
  (select count(*) from public.usuarios_clinica u where u.clinica_id = c.id and u.ativo),
  (select count(*) from public.profissionais p where p.clinica_id = c.id and p.ativo),
  (select count(*) from public.procedimentos p where p.clinica_id = c.id),
  (select count(*) from public.clientes k where k.clinica_id = c.id),
  (select count(*) from public.agendamentos g where g.clinica_id = c.id),
  (select count(*) from public.agendamentos g where g.clinica_id = c.id
     and g.inicio >= date_trunc('month', now() at time zone 'America/Bahia') at time zone 'America/Bahia'
     and g.inicio < (date_trunc('month', now() at time zone 'America/Bahia') + interval '1 month') at time zone 'America/Bahia'),
  greatest((select max(g.created_at) from public.agendamentos g where g.clinica_id = c.id), (select max(k.created_at) from public.clientes k where k.clinica_id = c.id)),
  (select max(a.last_sign_in_at) from public.usuarios_clinica u join auth.users a on a.id = u.user_id where u.clinica_id = c.id),
  (select coalesce(sum(b.valor), 0) from public.asaas_cobrancas b where b.clinica_id = c.id and b.status in ('pago','CONFIRMED','RECEIVED','RECEIVED_IN_CASH'))
from public.clinicas c where c.id = any (p_ids);
$$;

revoke all on function public.admin_is_real_clinic(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.admin_growth_report(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.admin_campaign_report(timestamptz, timestamptz) from public, anon, authenticated;
revoke all on function public.admin_subscription_snapshot() from public, anon, authenticated;
revoke all on function public.admin_clinic_health(uuid[]) from public, anon, authenticated;
grant execute on function public.admin_is_real_clinic(text, jsonb, text) to service_role;
grant execute on function public.admin_growth_report(timestamptz, timestamptz) to service_role;
grant execute on function public.admin_campaign_report(timestamptz, timestamptz) to service_role;
grant execute on function public.admin_subscription_snapshot() to service_role;
grant execute on function public.admin_clinic_health(uuid[]) to service_role;

commit;
