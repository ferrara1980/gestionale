-- Link opzionale alla cartella Google Drive della spedizione.
alter table public.shipments
  add column if not exists drive_url text not null default '';

notify pgrst, 'reload schema';
