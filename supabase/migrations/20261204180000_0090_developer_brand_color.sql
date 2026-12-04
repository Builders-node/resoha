-- 0090: колір бренду забудовника (як у LUN): заливка смуги «Project by» на сторінці ЖК і шапки VIP-сторінки.
-- Лише для VIP-сторінки (developer_vip, 0087). Власник без VIP колір не ставить; якщо VIP закінчився —
-- колір лишається в базі, але сайт його не показує.
alter table public.developers
  add column if not exists brand_color text not null default '';

alter table public.developers drop constraint if exists developers_brand_color_hex;
alter table public.developers
  add constraint developers_brand_color_hex check (brand_color = '' or brand_color ~ '^#[0-9a-f]{6}$');

-- окремий тригер, щоб не чіпати developers_guard (0087)
create or replace function public.developers_brand_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user not in ('authenticated', 'anon') or public.is_admin() then
    return new;
  end if;
  if new.brand_color <> '' and (tg_op = 'INSERT' or new.brand_color is distinct from old.brand_color)
     and not coalesce(public.developer_vip(new.id), false) then
    raise exception 'Brand colour is available on Proyecto Pro and Hogarli Ventas' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists developers_brand_guard on public.developers;
create trigger developers_brand_guard before insert or update on public.developers
  for each row execute function public.developers_brand_guard();
