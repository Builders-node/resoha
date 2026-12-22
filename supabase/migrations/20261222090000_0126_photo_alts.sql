-- Alt-текст фото оголошення для SEO (Google Images) і читачів екрана.
-- Ріелтор описує кожне фото у формі; зберігаємо { url фото: текст }, як photo_rooms (0048).
-- Порожньо — сайт складає alt сам із назви, кімнати й номера фото (lib/photoAlt.ts).
alter table public.listings
  add column if not exists photo_alts jsonb not null default '{}'::jsonb;

alter table public.listings drop constraint if exists listings_photo_alts_object;
alter table public.listings add constraint listings_photo_alts_object check (jsonb_typeof(photo_alts) = 'object');

grant select (photo_alts) on public.listings to anon, authenticated;
grant insert (photo_alts), update (photo_alts) on public.listings to authenticated;
