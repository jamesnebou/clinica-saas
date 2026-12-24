begin;

-- Visitas, cliques e formulários por página da NexaWi e por site de cliente. Só contagens, sem dados pessoais.
create index if not exists clinica_marketing_eventos_created_idx on public.clinica_marketing_eventos (created_at);
create index if not exists eventos_analiticos_site_idx on public.eventos_analiticos (occurred_at)
  where event_name in ('page_view', 'cta_click', 'lead_created', 'booking_created');

create or replace function public.admin_page_report(p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
with ev as (
  select coalesce(e.session_id, e.id::text) sessao, e.event_name nome, e.lead_id, e.metadata->>'segment' publico,
    case when e.event_name = 'demo_access' or e.pagina like '/dashboard%' then '/demo'
      else coalesce(nullif(rtrim(split_part(split_part(e.pagina, '?', 1), '#', 1), '/'), ''), '/') end pagina
  from public.clinica_marketing_eventos e
  where e.created_at >= p_from and e.created_at < p_to and e.pagina is not null and e.pagina not like '/onboarding%'
), marcado as (
  select ev.*,
    nome in ('landing_view', 'demo_access') visita,
    nome in ('cta_click', 'hero_primary_cta_click', 'hero_secondary_click', 'demo_click', 'demo_cta_click', 'pricing_click', 'whatsapp_click',
      'signup_click', 'segment_landing_click', 'plan_recommendation_click') clique,
    nome in ('lead_submit', 'signup_completed') envio
  from ev
), origem as (
  select sessao, min(coalesce(publico, 'geral')) publico from marcado where visita and pagina = '/teste-gratis' group by sessao
), paginas as (
  select pagina,
    count(distinct sessao) filter (where visita) visitantes,
    count(distinct sessao) filter (where clique) cliques,
    count(distinct sessao) filter (where nome = 'whatsapp_click') whatsapp,
    count(distinct sessao) filter (where nome in ('lead_form_start', 'signup_started', 'lead_submit', 'signup_completed')) comecaram,
    count(distinct coalesce(lead_id::text, sessao)) filter (where envio) enviaram,
    count(distinct sessao) filter (where nome = 'video_play') video
  from marcado group by pagina
), publicos as (
  select o.publico,
    count(distinct m.sessao) filter (where visita) visitantes,
    count(distinct m.sessao) filter (where clique) cliques,
    count(distinct m.sessao) filter (where nome in ('lead_form_start', 'lead_submit')) comecaram,
    count(distinct coalesce(m.lead_id::text, m.sessao)) filter (where envio) enviaram
  from marcado m join origem o on o.sessao = m.sessao where m.pagina = '/teste-gratis' group by o.publico
), sites as (
  select c.nome, c.slug,
    count(distinct coalesce(e.session_id, e.id::text)) filter (where e.event_name = 'page_view') visitantes,
    count(distinct coalesce(e.session_id, e.id::text)) filter (where e.event_name = 'cta_click') cliques,
    count(*) filter (where e.event_name = 'lead_created') contatos,
    count(*) filter (where e.event_name = 'booking_created') agendamentos
  from public.eventos_analiticos e join public.clinicas c on c.id = e.clinica_id
  where e.occurred_at >= p_from and e.occurred_at < p_to
    and e.event_name in ('page_view', 'cta_click', 'lead_created', 'booking_created')
  group by c.id, c.nome, c.slug
)
select jsonb_build_object(
  'paginas', (select coalesce(jsonb_agg(to_jsonb(p) order by p.visitantes desc, p.pagina), '[]'::jsonb) from (select * from paginas order by visitantes desc limit 100) p),
  'publicos', (select coalesce(jsonb_agg(to_jsonb(q) order by q.visitantes desc, q.publico), '[]'::jsonb) from publicos q),
  'sites', (select coalesce(jsonb_agg(to_jsonb(s) order by s.visitantes desc, s.nome), '[]'::jsonb) from (select * from sites order by visitantes desc limit 200) s),
  'total', (select jsonb_build_object(
    'visitantes', count(distinct sessao) filter (where nome = 'landing_view'),
    'cliques', count(distinct sessao) filter (where clique),
    'comecaram', count(distinct sessao) filter (where nome in ('lead_form_start', 'signup_started', 'lead_submit', 'signup_completed')),
    'enviaram', count(distinct sessao) filter (where envio)) from marcado)
);
$$;

revoke all on function public.admin_page_report(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.admin_page_report(timestamptz, timestamptz) to service_role;

commit;
