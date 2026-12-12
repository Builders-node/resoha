-- 0105: робочі контакти агента джерела в імпортованих оголошеннях (RE/MAX Honduras, 12.12.2026).
-- Картка зв'язку показує телефон і WhatsApp цього агента замість контактів власника облікового запису.
alter table public.listings
  add column if not exists source_agent_phone text not null default '',
  add column if not exists source_agent_email text not null default '';

grant select (source_agent_phone, source_agent_email) on public.listings to anon, authenticated;
