-- Esquema dos comentários no Supabase (PostgreSQL).
-- Execute no Supabase: SQL Editor -> New query -> cole -> Run.

create table if not exists public.comments (
  id         uuid primary key,
  page_id    text not null,
  page_url   text,
  page_title text,
  nickname   text not null,
  content    text not null,
  -- HMAC do IP do visitante: só serve para o limite de envios.
  ip_hash    text,
  status     text not null default 'pending' check (status in ('approved', 'pending')),
  created_at timestamptz not null default now()
);

-- Listagem pública de uma página.
create index if not exists comments_page_idx
  on public.comments (page_id, status, created_at desc);

-- Moderação por estado.
create index if not exists comments_status_idx
  on public.comments (status, created_at desc);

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
