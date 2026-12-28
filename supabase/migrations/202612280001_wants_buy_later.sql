begin;

-- "Buy later" details: what kind of piece it is, where it's from, and a link.
alter table public.wants
  add column if not exists category text,
  add column if not exists store text,
  add column if not exists link text;

commit;
