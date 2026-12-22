-- 0125: перегляди статей і гайдів (для колонки «Views» у /write і Admin → Blog; рішення Edward 22.12.2026).
-- Перегляд шле браузер зі сторінки тексту (ContentViewBeacon → /api/content/view): боти без JavaScript не рахуються.
-- Відвідувач — той самий хеш адреси + браузера + дня, що й у listing_events; один перегляд тексту на відвідувача за день.
-- Читати сирі рядки може лише адмін; автор бачить тільки суми по своїх текстах (content_view_counts).

create table if not exists public.content_views (
  id          bigint generated always as identity primary key,
  post_id     uuid not null references public.content_posts(id) on delete cascade,
  visitor     text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists content_views_post_idx on public.content_views (post_id, created_at);
create index if not exists content_views_dedupe_idx on public.content_views (visitor, post_id, created_at);

alter table public.content_views enable row level security;

drop policy if exists content_views_read on public.content_views;
create policy content_views_read on public.content_views for select using (public.is_admin());
revoke insert, update, delete on public.content_views from anon, authenticated;

create or replace function public.track_content_view(p_kind text, p_slug text, p_visitor text)
returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_post uuid;
  v_visitor text := left(coalesce(p_visitor, ''), 64);
begin
  select id into v_post from public.content_posts
   where kind = p_kind and slug = left(coalesce(p_slug, ''), 120) and status = 'published';
  if v_post is null then return false; end if;
  if exists (
    select 1 from public.content_views
     where visitor = v_visitor and post_id = v_post and created_at > now() - interval '1 day'
  ) then return false; end if;
  insert into public.content_views (post_id, visitor) values (v_post, v_visitor);
  return true;
end $$;

create or replace function public.track_content_view_s(p_secret text, p_kind text, p_slug text, p_visitor text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not private.server_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.track_content_view(p_kind, p_slug, p_visitor);
end $$;

revoke all on function public.track_content_view(text, text, text) from public, anon, authenticated;
revoke all on function public.track_content_view_s(text, text, text, text) from public;
grant execute on function public.track_content_view_s(text, text, text, text) to anon, authenticated;

-- Суми переглядів за p_days днів: адмін — усі тексти, автор — лише свої.
create or replace function public.content_view_counts(p_days int default 30)
returns table (post_id uuid, views bigint) language sql security definer stable set search_path = public as $$
  select v.post_id, count(*)::bigint
    from public.content_views v
   where v.created_at > now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 365)))
     and (public.is_admin() or public.content_is_mine(v.post_id))
   group by v.post_id;
$$;
revoke all on function public.content_view_counts(int) from public, anon;
grant execute on function public.content_view_counts(int) to authenticated;
