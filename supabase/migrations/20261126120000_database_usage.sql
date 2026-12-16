-- Dimensione del database, leggibile da ogni accesso autenticato.
-- Il browser la usa per la percentuale accanto a Sincronizzato.

create or replace function public.database_usage()
returns bigint
language sql
stable
security invoker
set search_path = public
as $$
  select pg_database_size(current_database());
$$;

revoke all on function public.database_usage() from public, anon;
grant execute on function public.database_usage() to authenticated;

notify pgrst, 'reload schema';
