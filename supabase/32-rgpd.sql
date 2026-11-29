-- V.1.10 : RGPD dans l'espace archer.
--  • À sa prochaine connexion, l'archer qui n'a pas encore donné son accord voit « Tes données » (ce que deviennent ses informations)
--    et donne son accord : la date est rangée sur sa fiche (accordRgpd).
--  • Dans ses paramètres, « Mes données » : il revoit ces explications et peut demander la suppression de ses données
--    (la demande arrive chez l'entraîneur, collection « rgpd »).
-- À lancer une fois dans Supabase (SQL Editor), après le script 31. Peut être relancé sans risque.

create or replace function public.archer_rgpd(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  return jsonb_build_object(
    'accord', coalesce((select data->>'accordRgpd' from docs where owner = p_owner and col = 'archers' and id = p_archer), ''),
    'naissance', coalesce((select data->>'naissance' from docs where owner = p_owner and col = 'archers' and id = p_archer), ''),
    'demande', (select data from docs where owner = p_owner and col = 'rgpd' and id = 'sup_' || p_archer and coalesce(data->>'statut', '') = 'nouveau'));
end $$;

create or replace function public.archer_rgpd_accord(p_owner uuid, p_archer text, p_parent boolean) returns text language plpgsql security definer set search_path = public as $$
declare d text := to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD');
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  update docs set data = data || jsonb_build_object('accordRgpd', d, 'accordRgpdParent', coalesce(p_parent, false)), updated_at = now()
    where owner = p_owner and col = 'archers' and id = p_archer;
  return d;
end $$;

create or replace function public.archer_rgpd_suppression(p_owner uuid, p_archer text, p_message text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  insert into docs (owner, col, id, data) values (p_owner, 'rgpd', 'sup_' || p_archer, jsonb_build_object('archerId', p_archer, 'type', 'suppression',
      'message', left(btrim(coalesce(p_message, '')), 1000), 'statut', 'nouveau', 'createdAt', (extract(epoch from now()) * 1000)::bigint))
    on conflict (owner, col, id) do update set data = excluded.data, updated_at = now();
end $$;
revoke all on function public.archer_rgpd(uuid, text), public.archer_rgpd_accord(uuid, text, boolean), public.archer_rgpd_suppression(uuid, text, text) from public, anon;
grant execute on function public.archer_rgpd(uuid, text), public.archer_rgpd_accord(uuid, text, boolean), public.archer_rgpd_suppression(uuid, text, text) to authenticated;
