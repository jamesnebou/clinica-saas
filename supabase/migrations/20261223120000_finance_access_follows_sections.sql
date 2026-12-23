begin;

-- O acesso ao financeiro no banco passa a seguir a mesma regra das telas
-- (src/lib/domain/permission-core.mjs): owner sempre entra; quem tem uma lista
-- de áreas personalizada segue a lista; os demais seguem o papel.
create or replace function app_private.finance_permitido_por_secoes(p_papel text, p_permissoes jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select p_papel = 'owner' or case
    when jsonb_typeof(p_permissoes -> 'secoes') = 'array' and (p_permissoes -> 'secoes') ?| array[
      'dashboard','agenda','notificacoes','clientes','prontuario','crm','profissionais','procedimentos','produtos','pedidos',
      'usuarios','configuracoes','financeiro','assinatura','tutoriais','bi','marketing','automacoes','integracoes','whatsapp']
      then (p_permissoes -> 'secoes') ? 'financeiro'
    else p_papel in ('admin', 'financeiro')
  end;
$$;
revoke all on function app_private.finance_permitido_por_secoes(text, jsonb) from public, anon, authenticated;

create or replace function app_private.finance_usuario_pode_gerir(p_clinica_id uuid)
returns boolean language sql security definer stable set search_path=public as $$
  select coalesce(current_setting('request.jwt.claim.role',true),auth.jwt()->>'role','')='service_role' or exists (
    select 1 from public.usuarios_clinica uc where uc.clinica_id=p_clinica_id and uc.ativo
      and (uc.user_id=auth.uid() or lower(uc.email)=lower(coalesce(auth.jwt()->>'email','')))
      and app_private.finance_permitido_por_secoes(uc.papel,uc.permissoes)
  );
$$;

create or replace function app_private.finance_usuario_configura(p_clinica_id uuid)
returns boolean language sql security definer stable set search_path=public as $$
  select coalesce(current_setting('request.jwt.claim.role',true),auth.jwt()->>'role','')='service_role' or exists (
    select 1 from public.usuarios_clinica uc where uc.clinica_id=p_clinica_id and uc.ativo and uc.papel in ('owner','admin')
      and (uc.user_id=auth.uid() or lower(uc.email)=lower(coalesce(auth.jwt()->>'email','')))
      and app_private.finance_permitido_por_secoes(uc.papel,uc.permissoes)
  );
$$;

commit;
