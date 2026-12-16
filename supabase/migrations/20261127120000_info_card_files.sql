-- Allegati delle schede Info Utili. I byte restano nel bucket privato allegati.

alter table public.info_cards
  add column if not exists files jsonb not null default '[]'::jsonb;

alter table public.info_cards
  drop constraint if exists info_cards_files_array;

alter table public.info_cards
  add constraint info_cards_files_array check (jsonb_typeof(files) = 'array');

notify pgrst, 'reload schema';
