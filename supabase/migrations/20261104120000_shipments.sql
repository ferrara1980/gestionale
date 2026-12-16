-- Registro spedizioni condiviso tra gli accessi autenticati.
-- Eseguire nel SQL Editor di Supabase (ruolo postgres), una volta.
-- Il browser usa solo la anon key. Non creare policy per anon e non mettere
-- la service role nel client: senza sessione queste policy non restituiscono righe.

create extension if not exists pgcrypto;

create or replace function public.set_shipments_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Su insert fissa il proprietario alla sessione. Su update impedisce di
-- spostare la riga su un altro utente. updated_at in insert resta quello
-- inviato, così la migrazione conserva la data originale.
create or replace function public.shipments_force_owner()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is null then
    raise exception 'Autenticazione obbligatoria';
  end if;

  if tg_op = 'INSERT' then
    new.user_id = auth.uid();
    if new.created_at is null then
      new.created_at = now();
    end if;
    if new.updated_at is null then
      new.updated_at = now();
    end if;
    return new;
  end if;

  new.user_id = old.user_id;
  return new;
end;
$$;

revoke all on function public.set_shipments_updated_at() from public, anon, authenticated;
revoke all on function public.shipments_force_owner() from public, anon, authenticated;

create table if not exists public.shipments (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete set null,
  project_name text not null,
  ship_date date not null,
  carrier text not null default '',
  status text not null default 'in_carico',
  shipped_at timestamptz,
  tracking text not null default '',
  notes text not null default '',
  -- Clienti, con indirizzi e pedane (lunghezza, larghezza, altezza, peso).
  customers jsonb not null default '[]'::jsonb,
  -- Righe merce. Senza questa colonna l'importazione perderebbe gli articoli.
  articles jsonb not null default '[]'::jsonb,
  -- Metadati allegati. I byte stanno nel bucket privato allegati.
  files jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipments_status_check check (
    status in ('in_carico', 'pronto', 'spedito', 'consegnato')
  ),
  constraint shipments_customers_array check (jsonb_typeof(customers) = 'array'),
  constraint shipments_articles_array check (jsonb_typeof(articles) = 'array'),
  constraint shipments_files_array check (jsonb_typeof(files) = 'array')
);

create index if not exists shipments_user_updated_idx
  on public.shipments (user_id, updated_at desc);

drop trigger if exists shipments_force_owner on public.shipments;
create trigger shipments_force_owner
  before insert or update on public.shipments
  for each row
  execute function public.shipments_force_owner();

drop trigger if exists shipments_set_updated_at on public.shipments;
create trigger shipments_set_updated_at
  before update on public.shipments
  for each row
  execute function public.set_shipments_updated_at();

alter table public.shipments replica identity full;

alter table public.shipments enable row level security;

drop policy if exists shipments_select on public.shipments;
create policy shipments_select
  on public.shipments
  for select
  to authenticated
  using (true);

drop policy if exists shipments_insert on public.shipments;
create policy shipments_insert
  on public.shipments
  for insert
  to authenticated
  with check (true);

drop policy if exists shipments_update on public.shipments;
create policy shipments_update
  on public.shipments
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists shipments_delete on public.shipments;
create policy shipments_delete
  on public.shipments
  for delete
  to authenticated
  using (true);

revoke all on table public.shipments from public, anon;
grant select, insert, update, delete on table public.shipments to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'shipments'
  ) then
    alter publication supabase_realtime add table public.shipments;
  end if;
end $$;

insert into storage.buckets (id, name, public, file_size_limit)
values ('allegati', 'allegati', false, 26214400)
on conflict (id) do update
set public = false,
    file_size_limit = 26214400;

drop policy if exists allegati_select on storage.objects;
create policy allegati_select
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'allegati');

drop policy if exists allegati_insert on storage.objects;
create policy allegati_insert
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'allegati');

drop policy if exists allegati_update on storage.objects;
create policy allegati_update
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'allegati')
  with check (bucket_id = 'allegati');

drop policy if exists allegati_delete on storage.objects;
create policy allegati_delete
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'allegati');
