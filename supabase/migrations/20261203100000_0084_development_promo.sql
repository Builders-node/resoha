-- 0084: рекламні формати для ЖК (сторінка «For developers», грудень 2026)
--
-- Досі ЖК можна було просунути лише як Featured. Тепер ще три види, лише для ЖК:
--   offer     — «Special offer»: пропозиція ЖК першою на /developments/offers, позначка на картці
--               в каталозі й на піні карти;
--   recommend — ЖК у блоці «Recommended developments» на сторінках інших ЖК;
--   map_logo  — пін ЖК на карті новобудов з логотипом забудовника, назвою і ціною «від».
-- Живі види ЖК promo_apply складає в developments.promo_flags (як listings.promo_flags з 0060).
-- Саму пропозицію (developments.offer) забудовник пише безкоштовно — вона завжди на сторінці ЖК
-- і на вітрині пропозицій; платний «offer» дає їй перші місця й позначки.
--
-- Міграція ідемпотентна; без DELETE і без DROP POLICY.

/* ---------- види просування ---------- */
alter table public.promo_packages drop constraint if exists promo_packages_product_check;
alter table public.promo_packages add constraint promo_packages_product_check
  check (product in ('featured', 'top', 'highlight', 'homepage', 'bump', 'premium_agent', 'offer', 'recommend', 'map_logo'));
alter table public.promo_campaigns drop constraint if exists promo_campaigns_product_check;
alter table public.promo_campaigns add constraint promo_campaigns_product_check
  check (product in ('featured', 'top', 'highlight', 'homepage', 'bump', 'premium_agent', 'offer', 'recommend', 'map_logo'));

-- Стартові ціни (адмін міняє їх на вкладці Promotions); далі ціни живуть лише в promo_packages.
insert into public.promo_packages (target_kind, product, days, price_cents) values
  ('development', 'offer',      14, 4900), ('development', 'offer',      30,  8900),
  ('development', 'recommend',  14, 6900), ('development', 'recommend',  30, 11900),
  ('development', 'map_logo',   30, 4900), ('development', 'map_logo',   90, 11900)
on conflict (target_kind, product, days) do nothing;

/* ---------- ЖК: позначки й пропозиція ---------- */
alter table public.developments
  add column if not exists promo_flags text[] not null default '{}',
  -- { "title": "5% off until March", "text": "…", "until": "2027-03-31" }
  add column if not exists offer jsonb not null default '{}'::jsonb;

create index if not exists developments_promo_flags_idx on public.developments using gin (promo_flags);

-- promo_flags пише лише promo_apply (власник таблиць); забудовник чи агент змінити їх не може
create or replace function public.development_promo_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.promo_flags := '{}';
  else
    new.promo_flags := old.promo_flags;
  end if;
  return new;
end $$;

drop trigger if exists developments_promo_guard on public.developments;
create trigger developments_promo_guard before insert or update on public.developments
  for each row execute function public.development_promo_guard();

/* ---------- promo_apply: тепер і для ЖК ---------- */
create or replace function public.promo_apply(p_kind text, p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_table text := case p_kind when 'listing' then 'listings' when 'development' then 'developments'
                   when 'building' then 'buildings' when 'agency' then 'agencies' end;
  v_live boolean;
  v_flags text[];
begin
  if v_table is null then return; end if;
  v_live := exists (select 1 from public.promo_campaigns c
    where c.target_kind = p_kind and c.target_id = p_id and c.status = 'active' and c.product = 'featured'
      and c.starts_at <= now() and c.ends_at > now());
  execute format(
    'update public.%I t set featured = t.featured_manual or $1,
       featured_rank = case when not t.featured and (t.featured_manual or $1)
         then coalesce((select max(featured_rank) from public.%I where featured), 0) + 1
         else t.featured_rank end
     where t.id = $2 and t.featured is distinct from (t.featured_manual or $1)', v_table, v_table)
  using v_live, p_id;

  if p_kind in ('listing', 'development') then
    select coalesce(array_agg(distinct c.product order by c.product), '{}') into v_flags
      from public.promo_campaigns c
      where c.target_kind = p_kind and c.target_id = p_id and c.status = 'active'
        and c.product <> 'bump'
        and c.starts_at <= now() and c.ends_at > now();
    if p_kind = 'listing' then
      update public.listings set promo_flags = v_flags where id = p_id and promo_flags is distinct from v_flags;
    else
      update public.developments set promo_flags = v_flags where id = p_id and promo_flags is distinct from v_flags;
    end if;
  end if;
end $$;
