-- 0122: усі гайди й статті блогу підписує Taras Chaus (рішення Edward 19.12.2026), а не «команда Hogarli».
-- Додаємо автора лише тим текстам, у яких його ще немає; наявні підписи не чіпаємо.
insert into public.content_post_authors (post_id, author_id, kind, role, role_es, bio, bio_es)
select p.id, a.id, 'author', null, null,
  $c$**About the author:** Taras Chaus is CBDO at Hogarli.$c$,
  $c$**Sobre el autor:** Taras Chaus es CBDO de Hogarli.$c$
from public.content_posts p
cross join public.content_authors a
where a.slug = 'taras-chaus'
  and not exists (select 1 from public.content_post_authors x where x.post_id = p.id and x.kind = 'author')
on conflict do nothing;
