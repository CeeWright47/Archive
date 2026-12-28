begin;

-- Inspiration groups. A photo can be in any number of them, listed in
-- inspo.group_ids. Ids of deleted groups are simply ignored.
create table if not exists public.inspo_groups (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  added bigint not null
);

create index if not exists inspo_groups_user_id_idx
  on public.inspo_groups (user_id);

alter table public.inspo_groups enable row level security;

grant select, insert, update, delete on table public.inspo_groups
  to authenticated;

drop policy if exists "Users manage own inspo groups" on public.inspo_groups;
create policy "Users manage own inspo groups"
  on public.inspo_groups for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

alter table public.inspo
  add column if not exists group_ids text[] not null default '{}';

commit;
