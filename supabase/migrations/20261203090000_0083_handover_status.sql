-- 0083: передача компанії забудовника стає прозорою. Власник профілю (або адмін) бачить у вікні
-- «Hand over», що саме перейде (сторінка, ЖК, юніти), чи є вже відкрите посилання, кому воно пішло,
-- до коли діє, — і може його скасувати, поки ніхто не прийняв.

/** Остання передача цього профілю й те, що перейде разом із ним. Лише власник профілю або адмін. */
create or replace function public.developer_handover_status(p_developer uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.developers; h public.developer_handovers;
begin
  select * into v from public.developers where id = p_developer;
  if not found or not (v.owner_id = auth.uid() or public.is_admin()) then
    raise exception 'Only the profile owner can hand it over';
  end if;
  select * into h from public.developer_handovers where developer_id = v.id order by created_at desc limit 1;
  return jsonb_build_object(
    'projects', (select count(*) from public.developments d
                  where d.developer_id = v.id and d.agent_id is not distinct from v.owner_id),
    'units', (select count(*) from public.listings l join public.developments d on d.id = l.development_id
               where d.developer_id = v.id and d.agent_id is not distinct from v.owner_id
                 and l.agent_id is not distinct from v.owner_id),
    'handover', case when h.id is null then null else jsonb_build_object(
      'token', case when h.accepted_at is null and h.revoked_at is null and h.expires_at >= now() then h.token end,
      'email', h.email,
      'createdAt', h.created_at,
      'expiresAt', h.expires_at,
      'acceptedAt', h.accepted_at,
      'status', case when h.accepted_at is not null then 'accepted' when h.revoked_at is not null then 'revoked'
                     when h.expires_at < now() then 'expired' else 'pending' end) end);
end $$;
revoke all on function public.developer_handover_status(uuid) from public, anon;
grant execute on function public.developer_handover_status(uuid) to authenticated;

/** Скасувати відкрите посилання: воно перестає працювати, профіль лишається за власником. */
create or replace function public.revoke_developer_handover(p_developer uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v public.developers;
begin
  select * into v from public.developers where id = p_developer;
  if not found or not (v.owner_id = auth.uid() or public.is_admin()) then
    raise exception 'Only the profile owner can hand it over';
  end if;
  update public.developer_handovers set revoked_at = now()
   where developer_id = v.id and accepted_at is null and revoked_at is null;
end $$;
revoke all on function public.revoke_developer_handover(uuid) from public, anon;
grant execute on function public.revoke_developer_handover(uuid) to authenticated;
