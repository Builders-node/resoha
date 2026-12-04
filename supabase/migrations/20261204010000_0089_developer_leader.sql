-- 0089: керівник компанії у VIP-картці бренду на сторінці забудовника (як у LUN): імʼя, посада, фото.
-- Telegram у соцмережах окремої колонки не потребує — він у developers.socials (jsonb, 0087).
alter table public.developers
  add column if not exists leader jsonb not null default '{}'::jsonb;

alter table public.developers drop constraint if exists developers_leader_object;
alter table public.developers
  add constraint developers_leader_object check (jsonb_typeof(leader) = 'object' and length(leader::text) <= 1000);
