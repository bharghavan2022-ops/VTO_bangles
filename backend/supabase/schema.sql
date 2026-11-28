-- Maison Lumière VTO: Supabase schema.
-- Row Level Security is ON with NO policies: browsers (anon/publishable key) can't read or write
-- anything directly. Only the FastAPI backend, connecting server-side as the database owner, can.

create table if not exists public.products (
  id          text primary key,
  category    text not null check (category in ('bangles','earrings','necklaces','rings')),
  price       numeric(12,2) not null,
  featured    boolean not null default false,
  sort_order  int not null default 0,
  data        jsonb not null,             -- full Product document (variants, try-on spec, …)
  updated_at  timestamptz not null default now()
);
create index if not exists products_category_idx on public.products (category);

create table if not exists public.favourites (
  client_id   uuid not null,              -- anonymous per-browser id, no PII
  product_id  text not null references public.products(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (client_id, product_id)
);

create table if not exists public.looks (
  id            text primary key,
  delete_token  text not null,
  product_ids   text[] not null default '{}',
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null
);
create index if not exists looks_expires_idx on public.looks (expires_at);

alter table public.products   enable row level security;
alter table public.favourites enable row level security;
alter table public.looks      enable row level security;

-- Consented look images (re-encoded JPEG, ≤ 2048 px), served only through the backend.
create table if not exists public.look_images (
  look_id  text primary key references public.looks(id) on delete cascade,
  jpeg     bytea not null
);
alter table public.look_images enable row level security;
