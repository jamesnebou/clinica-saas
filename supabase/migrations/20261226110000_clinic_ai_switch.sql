begin;

-- NexaWi IA desligada por clínica, no painel administrativo. Vazio = segue a regra geral de liberação.
alter table public.clinicas add column if not exists ai_disabled_at timestamptz;

-- Só a plataforma muda este campo: a dona não consegue religar pela conta dela.
create or replace function app_private.prevent_clinic_ai_self_assignment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if coalesce(auth.jwt()->>'role', nullif(current_setting('request.jwt.claim.role', true), ''),
    case when auth.uid() is null then current_user else 'authenticated' end)
    not in ('postgres', 'service_role', 'supabase_admin') then
    raise exception 'AI access is managed by the platform' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists prevent_clinic_ai_self_assignment on public.clinicas;
create trigger prevent_clinic_ai_self_assignment
before update on public.clinicas
for each row when (new.ai_disabled_at is distinct from old.ai_disabled_at)
execute function app_private.prevent_clinic_ai_self_assignment();

commit;
