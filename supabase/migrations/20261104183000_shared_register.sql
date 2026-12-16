-- Registro unico. Ogni utente autenticato legge e modifica tutte le spedizioni.
-- Senza sessione le policy non restituiscono righe: anon resta senza permessi.
-- user_id indica chi ha creato la scheda. Cancellare un accesso non cancella le schede.

alter table public.shipments drop constraint if exists shipments_user_id_fkey;
alter table public.shipments alter column user_id drop not null;
alter table public.shipments
  add constraint shipments_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;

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
