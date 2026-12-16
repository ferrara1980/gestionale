-- Schede di Info Utili, visibili a ogni accesso autenticato.

create table if not exists public.info_cards (
  id uuid primary key,
  user_id uuid references auth.users (id) on delete set null,
  kind text not null,
  name text not null default '',
  sites jsonb not null default '[]'::jsonb,
  body text not null default '',
  banner_path text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint info_cards_kind_check check (kind in ('spedizioniere', 'removalist', 'utilities')),
  constraint info_cards_sites_array check (jsonb_typeof(sites) = 'array')
);

create index if not exists info_cards_name_idx
  on public.info_cards (name);

create or replace function public.info_cards_force_owner()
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

revoke all on function public.info_cards_force_owner() from public, anon, authenticated;

drop trigger if exists info_cards_force_owner on public.info_cards;
create trigger info_cards_force_owner
  before insert or update on public.info_cards
  for each row
  execute function public.info_cards_force_owner();

drop trigger if exists info_cards_set_updated_at on public.info_cards;
create trigger info_cards_set_updated_at
  before update on public.info_cards
  for each row
  execute function public.set_shipments_updated_at();

alter table public.info_cards replica identity full;

alter table public.info_cards enable row level security;

drop policy if exists info_cards_select on public.info_cards;
create policy info_cards_select
  on public.info_cards
  for select
  to authenticated
  using (true);

drop policy if exists info_cards_insert on public.info_cards;
create policy info_cards_insert
  on public.info_cards
  for insert
  to authenticated
  with check (true);

drop policy if exists info_cards_update on public.info_cards;
create policy info_cards_update
  on public.info_cards
  for update
  to authenticated
  using (true)
  with check (true);

drop policy if exists info_cards_delete on public.info_cards;
create policy info_cards_delete
  on public.info_cards
  for delete
  to authenticated
  using (true);

revoke all on table public.info_cards from public, anon, authenticated;
grant select, insert, update, delete on table public.info_cards to authenticated;

do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'info_cards'
  ) then
    alter publication supabase_realtime add table public.info_cards;
  end if;
end $$;

notify pgrst, 'reload schema';
