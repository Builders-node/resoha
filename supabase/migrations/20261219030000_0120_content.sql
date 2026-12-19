-- Блог і гайди в базі (0120).
-- Досі статті блогу, гайди й автори жили в коді (lib/content/*.ts), а іспанський переклад — у словниках
-- з англійським рядком як ключем: будь-яку кому правив лише розробник. Тепер:
--   content_authors       — справжні автори: імʼя, роль, «про себе» EN/ES, фото, профілі (sameAs), звʼязок з акаунтом;
--   content_posts         — статті (kind = 'post') і гайди (kind = 'guide'): статус, дати, рубрика, текст EN і ES
--                           тим самим форматом блоків, що й у коді (абзаци, списки, таблиці, фото, цитати, FAQ, джерела);
--   content_post_authors  — хто написав (author) і хто перевірив (reviewer), з підписом під текстом EN/ES;
--   content_revisions     — кожна правка зберігає попередню версію: можна подивитися й відкотити.
-- Читати може будь-хто — лише опубліковане; писати — лише адмін (редактор в адмінці — наступний крок).
-- Сайт читає звідси (lib/content/store.ts), а якщо база порожня чи недоступна — бере код, як раніше.

create table if not exists public.content_authors (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  -- акаунт Hogarli, якщо автор — наш користувач (ріелтор, засновник); сторінка автора може вести на його профіль
  user_id     uuid references public.profiles(id) on delete set null,
  name        text not null check (length(trim(name)) between 2 and 80),
  role        text not null default '',
  role_es     text,
  about       text[] not null default '{}',
  about_es    text[],
  -- лише справжнє фото людини; немає — сторінка без фото
  photo       text check (photo is null or photo ~ '^https://'),
  -- справжні профілі людини поза сайтом (LinkedIn тощо) — ідуть у sameAs розмітки Person
  same_as     text[] not null default '{}' check (array_position(same_as, null) is null),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.content_posts (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind in ('post', 'guide')),
  slug        text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status      text not null default 'draft' check (status in ('draft', 'review', 'published', 'archived')),
  -- рубрика блогу (lib/content/blog.ts → TOPICS); у гайдів — порожньо
  topic       text check (topic is null or topic in ('buying', 'new-builds', 'living', 'market')),
  published   date not null default current_date,
  updated     date not null default current_date,
  -- коли востаннє перевірили джерела гайду
  checked     date,
  -- порядок, як у коді: список гайдів і однакові дати статей ідуть у цьому порядку
  sort        int not null default 0,
  -- увесь текст англійською: формат Post / Guide з lib/content (без slug, дат, рубрики й автора — вони в колонках)
  en          jsonb not null check (jsonb_typeof(en) = 'object'),
  -- те саме іспанською; null — показуємо англійський текст
  es          jsonb check (es is null or jsonb_typeof(es) = 'object'),
  created_by  uuid references public.profiles(id) on delete set null,
  updated_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (kind, slug)
);

create index if not exists content_posts_live_idx on public.content_posts (kind, status, published desc);

create table if not exists public.content_post_authors (
  post_id     uuid not null references public.content_posts(id) on delete cascade,
  author_id   uuid not null references public.content_authors(id) on delete restrict,
  kind        text not null default 'author' check (kind in ('author', 'reviewer')),
  position    int not null default 0,
  -- роль саме в цьому тексті, якщо інша, ніж у профілі
  role        text,
  role_es     text,
  -- підпис «About the author» під текстом
  bio         text,
  bio_es      text,
  primary key (post_id, author_id, kind)
);

create index if not exists content_post_authors_author_idx on public.content_post_authors (author_id);

create table if not exists public.content_revisions (
  id          bigint generated always as identity primary key,
  post_id     uuid not null references public.content_posts(id) on delete cascade,
  status      text not null,
  published   date,
  updated     date,
  checked     date,
  topic       text,
  en          jsonb not null,
  es          jsonb,
  -- хто зробив правку, яка замінила цю версію
  edited_by   uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

create index if not exists content_revisions_post_idx on public.content_revisions (post_id, created_at desc);

-- updated_at і попередня версія тексту при кожній правці
create or replace function public.content_touch() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists content_authors_touch on public.content_authors;
create trigger content_authors_touch before update on public.content_authors
  for each row execute function public.content_touch();

create or replace function public.content_posts_revision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  if (old.en, old.es, old.status, old.published, old.updated, old.checked, old.topic)
     is distinct from (new.en, new.es, new.status, new.published, new.updated, new.checked, new.topic) then
    insert into public.content_revisions (post_id, status, published, updated, checked, topic, en, es, edited_by)
    values (old.id, old.status, old.published, old.updated, old.checked, old.topic, old.en, old.es, auth.uid());
  end if;
  return new;
end $$;

drop trigger if exists content_posts_revision on public.content_posts;
create trigger content_posts_revision before update on public.content_posts
  for each row execute function public.content_posts_revision();

-- Права: гість бачить лише опубліковане, адмін — усе
alter table public.content_authors enable row level security;
alter table public.content_posts enable row level security;
alter table public.content_post_authors enable row level security;
alter table public.content_revisions enable row level security;

drop policy if exists content_authors_read on public.content_authors;
create policy content_authors_read on public.content_authors for select using (true);
drop policy if exists content_authors_admin on public.content_authors;
create policy content_authors_admin on public.content_authors for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists content_posts_read on public.content_posts;
create policy content_posts_read on public.content_posts for select using (status = 'published' or public.is_admin());
drop policy if exists content_posts_admin on public.content_posts;
create policy content_posts_admin on public.content_posts for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists content_post_authors_read on public.content_post_authors;
create policy content_post_authors_read on public.content_post_authors for select using (
  exists (select 1 from public.content_posts p where p.id = post_id and (p.status = 'published' or public.is_admin())));
drop policy if exists content_post_authors_admin on public.content_post_authors;
create policy content_post_authors_admin on public.content_post_authors for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists content_revisions_admin on public.content_revisions;
create policy content_revisions_admin on public.content_revisions for select using (public.is_admin());
revoke insert, update, delete on public.content_revisions from anon, authenticated;

