-- 0094: «Came from» у People → Account details. Звідки людина прийшла вперше (utm, referer, перша сторінка)
-- реєстрація кладе в auth.users.raw_user_meta_data.signup_source (кукі hg_ft, lib/firstTouch.ts).
-- admin_person_private (0093) тепер віддає й це поле. Лише адміну; таблиці не змінюються.

create or replace function public.admin_person_private(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare
  u auth.users;
begin
  if not public.is_admin() then raise exception 'Admins only' using errcode = '42501'; end if;
  select * into u from auth.users where id = p_id;
  return jsonb_build_object(
    'last_sign_in_at', u.last_sign_in_at,
    'email_confirmed_at', u.email_confirmed_at,
    'providers', coalesce(u.raw_app_meta_data -> 'providers', '[]'::jsonb),
    'signup_source', u.raw_user_meta_data -> 'signup_source',
    'favorites', (select count(*) from public.favorites f where f.user_id = p_id),
    'saved_searches', (select count(*) from public.saved_searches s where s.user_id = p_id)
  );
end $$;
revoke all on function public.admin_person_private(uuid) from public, anon;
grant execute on function public.admin_person_private(uuid) to authenticated;
