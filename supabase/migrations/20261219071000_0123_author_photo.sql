-- 0123: настоящее фото и LinkedIn автора Taras Chaus (прислал Edward 19.12.2026).
update public.content_authors
set photo = 'https://hogarli.com/photos/authors/taras-chaus.jpg',
    same_as = array['https://www.linkedin.com/in/taras-chaus-432670154/']::text[],
    updated_at = now()
where slug = 'taras-chaus';
