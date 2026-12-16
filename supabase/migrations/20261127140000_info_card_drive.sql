-- Link opzionale alla cartella Google Drive delle schede Utilities.

alter table public.info_cards
  add column if not exists drive_url text not null default '';

notify pgrst, 'reload schema';
