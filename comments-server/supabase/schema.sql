-- Esquema dos comentários no Supabase (PostgreSQL).
-- Execute no Supabase: SQL Editor -> New query -> cole -> Run.
-- Pode voltar a executar: as alterações são idempotentes.

create table if not exists public.comments (
  id         uuid primary key,
  page_id    text not null,
  page_url   text,
  page_title text,
  nickname   text not null,
  content    text not null,
  -- Resposta a outro comentário (null = comentário de topo).
  parent_id  uuid references public.comments (id) on delete cascade,
  -- SHA-256 do token devolvido ao autor; permite editar e apagar.
  token_hash text,
  -- HMAC do IP do visitante: só serve para o limite de envios.
  ip_hash    text,
  status     text not null default 'pending' check (status in ('approved', 'pending')),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);

-- Bases criadas antes das respostas: acrescenta as colunas em falta.
alter table public.comments add column if not exists parent_id uuid references public.comments (id) on delete cascade;
alter table public.comments add column if not exists token_hash text;
alter table public.comments add column if not exists edited_at timestamptz;

-- Listagem pública de uma página.
create index if not exists comments_page_idx
  on public.comments (page_id, status, created_at desc);

-- Moderação por estado.
create index if not exists comments_status_idx
  on public.comments (status, created_at desc);

-- Respostas de um comentário.
create index if not exists comments_parent_idx
  on public.comments (parent_id, created_at);

-- Limite por IP.
create index if not exists comments_rate_idx
  on public.comments (ip_hash, created_at desc);

-- A API usa a service role key, que ignora RLS; sem políticas, a chave
-- pública (anon) não consegue ler nem escrever comentários.
alter table public.comments enable row level security;

-- Em projectos Supabase recentes, o service_role não recebe privilégios
-- automaticamente sobre tabelas criadas manualmente. Concede-os explicitamente.
grant select, insert, update, delete on public.comments to service_role;

-- Fila dos avisos do Telegram: uma linha por chat, apagada depois do envio.
-- É gravada antes de a resposta ao visitante sair, por isso um aviso não se
-- perde se a função for congelada logo a seguir; sai no próximo flush.
create table if not exists public.telegram_outbox (
  id         uuid primary key,
  chat_id    text not null,
  message    text not null,
  keyboard   jsonb,
  -- Tentativas falhadas: um aviso que falha sempre (chat errado, bot
  -- bloqueado) é descartado depois de algumas, para não prender os novos.
  attempts        int not null default 0,
  -- Início da série de falhas: o descarte também exige que ela dure, para um
  -- apagão curto do Telegram não apagar avisos.
  first_failed_at timestamptz,
  last_error      text,
  -- Quando preenchido, o aviso foi descartado (erro permanente ou série
  -- esgotada) mas a linha e o erro ficam para consulta; não é reenviado.
  dropped_at      timestamptz,
  created_at      timestamptz not null default now()
);

-- Fila criada antes do contador de tentativas.
alter table public.telegram_outbox add column if not exists attempts int not null default 0;
alter table public.telegram_outbox add column if not exists first_failed_at timestamptz;
alter table public.telegram_outbox add column if not exists last_error text;
alter table public.telegram_outbox add column if not exists dropped_at timestamptz;

create index if not exists telegram_outbox_created_idx
  on public.telegram_outbox (created_at);

-- O flush lê primeiro os avisos que ainda não falharam.
create index if not exists telegram_outbox_attempts_idx
  on public.telegram_outbox (attempts, created_at);

-- Mensagens do formulário de contacto (páginas com «Formulário» ligado).
-- A caixa de entrada é lida pela API de administração, com o ADMIN_TOKEN.
create table if not exists public.form_messages (
  id         uuid primary key,
  -- Identificador do formulário (data-form-id da página; ex.: contacto).
  form_id    text not null,
  name       text not null,
  email      text,
  subject    text,
  message    text not null,
  page_url   text,
  page_title text,
  -- HMAC do IP do visitante: só serve para o limite de envios.
  ip_hash    text,
  status     text not null default 'unread' check (status in ('unread', 'read')),
  created_at timestamptz not null default now()
);

create index if not exists form_messages_status_idx
  on public.form_messages (status, created_at desc);

-- Limite por IP do formulário.
create index if not exists form_messages_rate_idx
  on public.form_messages (ip_hash, created_at desc);

alter table public.form_messages enable row level security;

-- Ver comentário acima sobre privilégios do service_role.
grant select, insert, update, delete on public.form_messages to service_role;

-- Newsletter própria (fase 1): subscritores guardados pelo comments-server em
-- /api/newsletter/subscribe. O email é único em minúsculas; cancelar marca
-- estado='cancelado' e guarda a data (a linha fica, para o histórico e a
-- exportação não misturarem cancelados com ativos). O token_hash é o SHA-256
-- da ligação de cancelamento; o token em claro nunca é guardado.
create table if not exists public.inscritos (
  id           uuid primary key,
  email        text not null,
  estado       text not null default 'ativo' check (estado in ('ativo', 'cancelado')),
  origem       text,
  token_hash   text,
  ip_hash      text,
  cancelled_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Um email, uma linha: inscrever quem já existe atualiza a mesma linha
-- (reativa quem cancelou) em vez de criar duplicado. A unicidade é uma
-- restrição simples no email: o upsert do serviço usa on_conflict=email, e o
-- ON CONFLICT do PostgREST exige uma restrição (não um índice de expressão
-- sobre lower(email), que devolve erro 42P10).
-- Repetível: se a restrição já existir, o bloco não faz nada. Correr o
-- ficheiro outra vez não dá erro.
do $$
begin
  alter table public.inscritos
    add constraint inscritos_email_key unique (email);
exception
  when duplicate_object then null;
end $$;

create unique index if not exists inscritos_email_idx
  on public.inscritos (lower(email));

create index if not exists inscritos_estado_idx
  on public.inscritos (estado, created_at desc);

-- Limite por IP das inscrições.
create index if not exists inscritos_rate_idx
  on public.inscritos (ip_hash, created_at desc);

alter table public.inscritos enable row level security;

-- Ver comentário acima sobre privilégios do service_role.
grant select, insert, update, delete on public.inscritos to service_role;

alter table public.telegram_outbox enable row level security;

-- Ver comentário acima sobre privilégios do service_role.
grant select, insert, update, delete on public.telegram_outbox to service_role;

-- Opcional: leitura pública apenas dos aprovados, caso queira consultar a
-- tabela diretamente com a chave anon.
-- create policy "comentarios aprovados sao publicos"
--   on public.comments for select
--   using (status = 'approved');
