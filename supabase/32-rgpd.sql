-- V.1.10 : RGPD dans l'espace archer.
--  • À sa prochaine connexion, l'archer qui n'a pas encore donné son accord voit « Tes données » (ce que deviennent ses informations)
--    et donne son accord : la date est rangée sur sa fiche (accordRgpd).
--  • Dans ses paramètres, « Mes données » : il revoit ces explications et peut demander la suppression de ses données
--    (la demande arrive chez l'entraîneur, collection « rgpd »).
--  • L'archer complète lui-même les informations qui manquent sur sa fiche (naissance, sexe, arc, licence, téléphones) :
--    seulement les cases vides, jamais ce que l'entraîneur a déjà rempli.
-- À lancer une fois dans Supabase (SQL Editor), après le script 31. Peut être relancé sans risque.

create or replace function public.archer_rgpd(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  return (select jsonb_build_object(
    'accord', coalesce(data->>'accordRgpd', ''), 'naissance', coalesce(data->>'naissance', ''), 'sexe', coalesce(data->>'sexe', ''),
    'arcs', case when jsonb_typeof(data->'arcs') = 'array' then data->'arcs' else '[]'::jsonb end,
    'federations', case when jsonb_typeof(data->'federations') = 'array' then data->'federations' else '[]'::jsonb end,
    'licences', case when jsonb_typeof(data->'licences') = 'object' then data->'licences' else '{}'::jsonb end,
    'tel', coalesce(data->>'tel', ''), 'tel2', coalesce(data->>'tel2', '')) from docs where owner = p_owner and col = 'archers' and id = p_archer) || jsonb_build_object(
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
create or replace function public.archer_completer(p_owner uuid, p_archer text, p_data jsonb) returns void language plpgsql security definer set search_path = public as $$
declare cur jsonb; d jsonb := coalesce(p_data, '{}'::jsonb); n jsonb := '{}'::jsonb; v text; arcs jsonb; lic jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  select data into cur from docs where owner = p_owner and col = 'archers' and id = p_archer;
  if cur is null or jsonb_typeof(d) <> 'object' then return; end if;
  v := coalesce(d->>'naissance', ''); if coalesce(cur->>'naissance', '') = '' and v ~ '^(19|20)[0-9]{2}-[0-9]{2}-[0-9]{2}$' then n := n || jsonb_build_object('naissance', v); end if;
  v := coalesce(d->>'sexe', ''); if coalesce(cur->>'sexe', '') = '' and v in ('F', 'H') then n := n || jsonb_build_object('sexe', v); end if;
  foreach v in array array['tel', 'tel2'] loop
    if coalesce(cur->>v, '') = '' and btrim(coalesce(d->>v, '')) ~ '^[0-9 +.()-]{6,25}$' then n := n || jsonb_build_object(v, btrim(d->>v)); end if;
  end loop;
  if jsonb_array_length(case when jsonb_typeof(cur->'arcs') = 'array' then cur->'arcs' else '[]'::jsonb end) = 0 then
    arcs := coalesce((select jsonb_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(d->'arcs') = 'array' then d->'arcs' else '[]'::jsonb end) x
      where x in ('Classique', 'Poulies', 'Barebow', 'Arc droit', 'Arc chasse')), '[]'::jsonb);
    if jsonb_array_length(arcs) > 0 then n := n || jsonb_build_object('arcs', arcs); end if;
  end if;
  lic := case when jsonb_typeof(cur->'licences') = 'object' then cur->'licences' else '{}'::jsonb end;
  foreach v in array array['FFTA', 'UFOLEP'] loop
    if coalesce(lic->>v, '') = '' and regexp_replace(coalesce(d->'licences'->>v, ''), '[^0-9A-Za-z]', '', 'g') <> '' then
      lic := lic || jsonb_build_object(v, left(regexp_replace(d->'licences'->>v, '[^0-9A-Za-z]', '', 'g'), 20)); n := n || jsonb_build_object('licences', lic); end if;
  end loop;
  if n <> '{}'::jsonb then update docs set data = data || n, updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer; end if;
end $$;
revoke all on function public.archer_completer(uuid, text, jsonb) from public, anon;
grant execute on function public.archer_completer(uuid, text, jsonb) to authenticated;

revoke all on function public.archer_rgpd(uuid, text), public.archer_rgpd_accord(uuid, text, boolean), public.archer_rgpd_suppression(uuid, text, text) from public, anon;
grant execute on function public.archer_rgpd(uuid, text), public.archer_rgpd_accord(uuid, text, boolean), public.archer_rgpd_suppression(uuid, text, text) to authenticated;
