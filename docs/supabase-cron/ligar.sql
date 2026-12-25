begin;

-- Agenda as rotinas pelo Supabase, sem depender do GitHub Actions nem da Vercel Pro.
-- Antes de rodar, guardar no Vault: nexawi_cron_url (endereco do site) e nexawi_cron_secret (o CRON_SECRET da Vercel).
-- Pode rodar de novo: cron.schedule com o mesmo nome so atualiza o horario.
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function app_private.call_app_cron(p_job text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  v_url text;
  v_secret text;
begin
  if p_job is null or p_job not in ('notifications', 'automations', 'meta-capi') then
    raise exception 'rotina desconhecida';
  end if;
  select rtrim(decrypted_secret, '/') into v_url from vault.decrypted_secrets where name = 'nexawi_cron_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'nexawi_cron_secret';
  if coalesce(v_url, '') !~ '^https://[a-z0-9.-]+$' or coalesce(v_secret, '') = '' then
    raise exception 'nexawi_cron_url ou nexawi_cron_secret ausente ou invalido no Vault';
  end if;
  return net.http_get(
    url := v_url || '/api/cron/' || p_job,
    headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret, 'Accept', 'application/json'),
    timeout_milliseconds := 58000
  );
end;
$$;
revoke all on function app_private.call_app_cron(text) from public, anon, authenticated, service_role;

select cron.schedule('nexawi-notifications', '*/5 * * * *', $$select app_private.call_app_cron('notifications')$$);
select cron.schedule('nexawi-automations', '2-59/10 * * * *', $$select app_private.call_app_cron('automations')$$);
select cron.schedule('nexawi-meta-capi', '3-59/15 * * * *', $$select app_private.call_app_cron('meta-capi')$$);
-- As reservas vencidas da loja ja rodam no banco real pela rotina antiga 'expirar-pedidos-loja': nao duplicar.
-- Guarda sete dias de historico, so das rotinas daqui: o agendador e dividido com outro sistema.
select cron.schedule('nexawi-cron-cleanup', '20 7 * * *', $$delete from cron.job_run_details where end_time < now() - interval '7 days' and jobid in (select jobid from cron.job where jobname like 'nexawi-%')$$);

commit;
