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
  -- Email do autor: privado, nunca sai na API pública. Serve para avisar
  -- quando alguém responde ao comentário.
  email      text,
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
alter table public.comments add column if not exists email text;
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

-- Opcional: leitura pública apenas dos aprovados, caso queira consultar a
-- tabela diretamente com a chave anon.
-- create policy "comentarios aprovados sao publicos"
--   on public.comments for select
--   using (status = 'approved');
