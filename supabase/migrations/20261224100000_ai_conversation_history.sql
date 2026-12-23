begin;

-- Histórico da NexaWi IA: cada conversa pertence a um usuário dentro de uma clínica
-- e expira 30 dias depois da última pergunta. O acesso é só pelo servidor, que
-- confere usuário, clínica e áreas liberadas (src/lib/ai/conversation-store.mjs).
create table public.ai_conversations (
  id uuid primary key,
  clinica_id uuid not null references public.clinicas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  sources text[] not null default '{}',
  memory jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days'
);

create index ai_conversations_owner_idx on public.ai_conversations (user_id, clinica_id, updated_at desc);
create index ai_conversations_expires_idx on public.ai_conversations (expires_at);

create table public.ai_conversation_messages (
  id bigint generated always as identity primary key,
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content jsonb not null check (octet_length(content::text) <= 16384),
  created_at timestamptz not null default now()
);

create index ai_conversation_messages_conversation_idx on public.ai_conversation_messages (conversation_id, id);

alter table public.ai_conversations enable row level security;
alter table public.ai_conversation_messages enable row level security;

revoke all on public.ai_conversations from public, anon, authenticated;
revoke all on public.ai_conversation_messages from public, anon, authenticated;
grant select, insert, update, delete on public.ai_conversations to service_role;
grant select, insert, delete on public.ai_conversation_messages to service_role;

commit;
