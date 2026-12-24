begin;

-- Comunicado em popup, com imagem e data para sair do ar. Os avisos que já existem continuam no topo da tela.
alter table public.system_announcements
  add column if not exists kind text not null default 'aviso',
  add column if not exists image_url text,
  add column if not exists expires_at timestamptz;

alter table public.system_announcements
  drop constraint if exists system_announcements_kind_check,
  drop constraint if exists system_announcements_body_check;

-- O popup pode ser só a imagem. O aviso de texto continua exigindo mensagem.
alter table public.system_announcements
  add constraint system_announcements_kind_check check (kind in ('aviso', 'popup')),
  add constraint system_announcements_body_check check (
    char_length(btrim(body)) between 10 and 3000
    or (kind = 'popup' and image_url is not null and char_length(btrim(body)) <= 3000)
  );

commit;
