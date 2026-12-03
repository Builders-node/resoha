-- 0082: закріплені рядки. Кожен акаунт сам закріплює потрібні компанії забудовника, агенції чи ЖК,
-- щоб у довгих списках кабінету й адмінки вони стояли першими і не доводилось їх шукати.
-- Закріплення особисте: інші люди (і інші адміни) його не бачать.

create table if not exists public.pins (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  kind       text not null check (kind in ('developer', 'agency', 'development')),
  target_id  uuid not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, target_id)
);

alter table public.pins enable row level security;

drop policy if exists pins_own on public.pins;
create policy pins_own on public.pins for all
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, delete on public.pins to authenticated;
