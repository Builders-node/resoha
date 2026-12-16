-- Боти в аналітиці (0118).
-- Досі перегляд записувався під час рендера сторінки, тож його рахував будь-який скрапер: з 12.12.2026
-- «відвідувачів» стало майже стільки ж, скільки переглядів, дві третини відомих країн — Сингапур.
-- Тепер перегляд шле браузер (ViewBeacon), а сервер пише сюди кожен рендер сторінки обʼєкта чи ЖК:
--   bot ≠ '' — відомий бот за User-Agent (Googlebot, GPTBot…);
--   bot = '' — схожий на браузер; якщо від цього відвідувача так і не прийшов перегляд з браузера,
--              це бот без JavaScript (скрапер). Так адмінка показує, скільки ботів і яких.
-- Відвідувач — той самий хеш адреси + браузера + дня, що й у listing_events.

create table if not exists public.page_renders (
  id          bigint generated always as identity primary key,
  kind        text not null default 'listing' check (kind in ('listing', 'development')),
  bot         text not null default '',
  visitor     text not null default '',
  device      text not null default 'desktop' check (device in ('mobile', 'desktop')),
  country     text check (country ~ '^[A-Z]{2}$'),
  created_at  timestamptz not null default now()
);

create index if not exists page_renders_time_idx on public.page_renders (created_at);
create index if not exists page_renders_dedupe_idx on public.page_renders (visitor, created_at);

alter table public.page_renders enable row level security;

drop policy if exists page_renders_read on public.page_renders;
create policy page_renders_read on public.page_renders for select using (public.is_admin());
revoke insert, update, delete on public.page_renders from anon, authenticated;

-- Один рендер на відвідувача (або бота) за 30 хвилин: оновлення сторінки не множить ботів.
create or replace function public.track_render(
  p_kind text, p_bot text, p_visitor text, p_device text, p_country text default null
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_bot text := left(coalesce(p_bot, ''), 40);
  v_visitor text := left(coalesce(p_visitor, ''), 64);
begin
  if exists (
    select 1 from public.page_renders
    where visitor = v_visitor and bot = v_bot and created_at > now() - interval '30 minutes'
  ) then return false; end if;
  insert into public.page_renders (kind, bot, visitor, device, country)
  values (case when p_kind = 'development' then 'development' else 'listing' end, v_bot, v_visitor,
          case when p_device = 'mobile' then 'mobile' else 'desktop' end,
          case when upper(coalesce(p_country, '')) ~ '^[A-Z]{2}$' then upper(p_country) end);
  return true;
end $$;

create or replace function public.track_render_s(
  p_secret text, p_kind text, p_bot text, p_visitor text, p_device text, p_country text default null
) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not private.server_ok(p_secret) then raise exception 'Not allowed' using errcode = '42501'; end if;
  return public.track_render(p_kind, p_bot, p_visitor, p_device, p_country);
end $$;

revoke all on function public.track_render(text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.track_render_s(text, text, text, text, text, text) from public;
grant execute on function public.track_render_s(text, text, text, text, text, text) to anon, authenticated;
