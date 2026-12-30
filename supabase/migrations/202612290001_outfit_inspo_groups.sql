begin;

-- Outfits marked "Add to inspiration" can be in inspiration groups too.
alter table public.outfits
  add column if not exists group_ids text[] not null default '{}';

commit;
