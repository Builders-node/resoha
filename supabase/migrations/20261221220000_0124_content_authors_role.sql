-- 0124: роль «Автор» (рішення Edward 21.12.2026).
-- Адмін видає роль конкретній людині в Admin → People. Автор у своєму робочому місці (/write) пише статті блогу
-- й гайди, сам їх публікує і править — але лише свої. Чужі тексти, підпис іншої людини й роль собі він не змінює.
--   profiles.is_author          — прапорець ролі (змінює лише адмін, як is_admin);
--   content_authors.user_id     — звʼязок акаунта з публічним автором /authors/<slug>; рядок створює сайт, коли адмін видає роль;
--   «свій текст»                — у content_post_authors автор = рядок content_authors цього акаунта, або текст створив він сам.

alter table public.profiles add column if not exists is_author boolean not null default false;

create unique index if not exists content_authors_user_idx on public.content_authors (user_id) where user_id is not null;

create or replace function public.is_author()
returns boolean language sql security definer stable set search_path = public as $$
  select coalesce((select p.is_author and p.active from public.profiles p where p.id = auth.uid()), false);
$$;
grant execute on function public.is_author() to authenticated;

-- рядок автора поточного акаунта
create or replace function public.content_my_author()
returns uuid language sql security definer stable set search_path = public as $$
  select a.id from public.content_authors a where a.user_id = auth.uid() limit 1;
$$;
grant execute on function public.content_my_author() to authenticated;

-- текст належить поточному автору (security definer — щоб політики двох таблиць не викликали одна одну по колу)
create or replace function public.content_is_mine(p_post uuid)
returns boolean language sql security definer stable set search_path = public as $$
  select public.is_author() and (
    exists (select 1 from public.content_posts p where p.id = p_post and p.created_by = auth.uid())
    or exists (
      select 1 from public.content_post_authors pa
      join public.content_authors a on a.id = pa.author_id
      where pa.post_id = p_post and pa.kind = 'author' and a.user_id = auth.uid()
    )
  );
$$;
grant execute on function public.content_is_mine(uuid) to authenticated;

-- Роль автора, як і адміна, змінює лише адмін (окремий тригер — profiles_guard лишаємо як є)
create or replace function public.profiles_author_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin()
     and new.is_author is distinct from old.is_author then
    raise exception 'Only an admin can change this' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists profiles_author_guard on public.profiles;
create trigger profiles_author_guard before update on public.profiles
  for each row execute function public.profiles_author_guard();

/* ---------- Тексти ---------- */

drop policy if exists content_posts_read on public.content_posts;
create policy content_posts_read on public.content_posts for select
  -- created_by прямо в політиці: щойно вставлений рядок функція content_is_mine ще не бачить (insert … returning)
  using (status = 'published' or public.is_admin() or public.content_is_mine(id)
         or (created_by = (select auth.uid()) and public.is_author()));

drop policy if exists content_posts_author_insert on public.content_posts;
create policy content_posts_author_insert on public.content_posts for insert to authenticated
  with check (public.is_author() and created_by = (select auth.uid()));

drop policy if exists content_posts_author_update on public.content_posts;
create policy content_posts_author_update on public.content_posts for update to authenticated
  using (public.content_is_mine(id)) with check (public.content_is_mine(id));

-- видалити можна лише свою чернетку; опубліковане автор знімає в архів
drop policy if exists content_posts_author_delete on public.content_posts;
create policy content_posts_author_delete on public.content_posts for delete to authenticated
  using (status = 'draft' and public.content_is_mine(id));

-- автор не передає текст і не змінює, хто його створив
create or replace function public.content_posts_author_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin()
     and new.created_by is distinct from old.created_by then
    raise exception 'Only an admin can change this' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists content_posts_author_guard on public.content_posts;
create trigger content_posts_author_guard before update on public.content_posts
  for each row execute function public.content_posts_author_guard();

/* ---------- Підпис: автор ставить під своїм текстом лише себе ---------- */

drop policy if exists content_post_authors_read on public.content_post_authors;
create policy content_post_authors_read on public.content_post_authors for select using (
  exists (select 1 from public.content_posts p where p.id = post_id and (p.status = 'published' or public.is_admin()))
  or public.content_is_mine(post_id));

drop policy if exists content_post_authors_author on public.content_post_authors;
create policy content_post_authors_author on public.content_post_authors for all to authenticated
  using (public.content_is_mine(post_id) and author_id = public.content_my_author())
  with check (public.content_is_mine(post_id) and author_id = public.content_my_author() and kind = 'author');

/* ---------- Версії свого тексту ---------- */

drop policy if exists content_revisions_author on public.content_revisions;
create policy content_revisions_author on public.content_revisions for select using (public.content_is_mine(post_id));

/* ---------- Сторінка автора: свою роль і «про себе» автор править сам ---------- */

drop policy if exists content_authors_self on public.content_authors;
create policy content_authors_self on public.content_authors for update to authenticated
  using (public.is_author() and user_id = (select auth.uid()))
  with check (public.is_author() and user_id = (select auth.uid()));

create or replace function public.content_authors_guard()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and not public.is_admin()
     and (new.slug is distinct from old.slug or new.user_id is distinct from old.user_id) then
    raise exception 'Only an admin can change this' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists content_authors_guard on public.content_authors;
create trigger content_authors_guard before update on public.content_authors
  for each row execute function public.content_authors_guard();
