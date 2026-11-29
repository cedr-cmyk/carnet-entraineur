-- V.1.10 : l'archer peut lui-même noter son numéro de téléphone et celui de ses parents (Paramètres de son espace).
-- Ils arrivent sur sa fiche (champs « Téléphone » et « Téléphone des parents »), pour les boutons WhatsApp / SMS / appel
-- et pour « Prévenir mes archers ». Seuls des chiffres, espaces, points, tirets et « + » sont acceptés.
-- À lancer une fois dans Supabase (SQL Editor), après le script 29. Peut être relancé sans risque.

create or replace function public.archer_tels(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  return coalesce((select jsonb_build_object('tel', coalesce(data->>'tel', ''), 'tel2', coalesce(data->>'tel2', '')) from docs where owner = p_owner and col = 'archers' and id = p_archer), '{}'::jsonb);
end $$;

create or replace function public.archer_tels_ecrire(p_owner uuid, p_archer text, p_tel text, p_tel2 text) returns void language plpgsql security definer set search_path = public as $$
declare t1 text := btrim(coalesce(p_tel, '')); t2 text := btrim(coalesce(p_tel2, ''));
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if t1 !~ '^[0-9 +.()-]{0,25}$' or t2 !~ '^[0-9 +.()-]{0,25}$' then raise exception 'numero invalide'; end if;
  update docs set data = data || jsonb_build_object('tel', t1, 'tel2', t2), updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer;
end $$;
revoke all on function public.archer_tels(uuid, text), public.archer_tels_ecrire(uuid, text, text, text) from public, anon;
grant execute on function public.archer_tels(uuid, text), public.archer_tels_ecrire(uuid, text, text, text) to authenticated;
