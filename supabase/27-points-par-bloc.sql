-- V.1.10 : points à vérifier avant de tirer, rangés par bloc : général, puis par discipline (salle, extérieur, campagne…) et par distance (18 m, 70 m…).
-- Forme : { "general": ["…"], "blocs": [ { "k": "disc:campagne", "points": ["…"] }, { "k": "dist:18", "points": ["…"] } ] }
-- (une ancienne liste simple est lue comme le bloc « général »).
-- À lancer une fois dans Supabase (SQL Editor), après le script 26. Peut être relancé sans risque. Ne change rien à ce qui existe.

-- une liste de points propre : 20 au plus, 200 caractères chacun, sans ligne vide
create or replace function public.points_tir_liste(p jsonb) returns jsonb language sql immutable set search_path = public as $$
  select case when jsonb_typeof(p) <> 'array' then '[]'::jsonb else
    coalesce((select jsonb_agg(left(btrim(x), 200) order by n) from (select x, n from jsonb_array_elements_text(p) with ordinality t(x, n) where btrim(x) <> '' order by n limit 20) s), '[]'::jsonb) end
$$;

-- tout le carnet de points : bloc général + 15 blocs au plus
create or replace function public.points_tir_propre(p jsonb) returns jsonb language plpgsql immutable set search_path = public as $$
declare bl jsonb := '[]'::jsonb; b jsonb; n int := 0;
begin
  if jsonb_typeof(p) = 'array' then p := jsonb_build_object('general', p); end if;
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'liste attendue'; end if;
  if jsonb_typeof(p->'blocs') = 'array' then
    for b in select value from jsonb_array_elements(p->'blocs') loop
      exit when n >= 15;
      if jsonb_typeof(b) = 'object' and coalesce(b->>'k', '') ~ '^(disc|dist):[a-z0-9]{1,12}$' then
        bl := bl || jsonb_build_array(jsonb_build_object('k', b->>'k', 'points', public.points_tir_liste(b->'points'))); n := n + 1;
      end if;
    end loop;
  end if;
  return jsonb_build_object('general', public.points_tir_liste(p->'general'), 'blocs', bl);
end $$;

create or replace function public.archer_points_tir(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb; a jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_points_ouverts(p_owner, p_archer) then return jsonb_build_object('coach', '[]'::jsonb, 'archer', '[]'::jsonb); end if;
  select case when jsonb_typeof(data->'pointsTir') in ('array', 'object') then data->'pointsTir' else '[]'::jsonb end into c from docs where owner = p_owner and col = 'archers' and id = p_archer;
  select case when jsonb_typeof(data->'points') in ('array', 'object') then data->'points' else '[]'::jsonb end into a from docs where owner = p_owner and col = 'pointsTirArcher' and id = p_archer;
  return jsonb_build_object('coach', coalesce(c, '[]'::jsonb), 'archer', coalesce(a, '[]'::jsonb));
end $$;

create or replace function public.archer_points_tir_ecrire(p_owner uuid, p_archer text, p_points jsonb) returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_points_ouverts(p_owner, p_archer) then raise exception 'reserve aux testeurs'; end if;
  insert into docs (owner, col, id, data) values (p_owner, 'pointsTirArcher', p_archer,
      jsonb_build_object('archerId', p_archer, 'points', public.points_tir_propre(p_points), 'majLe', (extract(epoch from now()) * 1000)::bigint))
    on conflict (owner, col, id) do update set data = excluded.data, updated_at = now();
end $$;
revoke all on function public.points_tir_liste(jsonb), public.points_tir_propre(jsonb) from public, anon;
revoke all on function public.archer_points_tir(uuid, text), public.archer_points_tir_ecrire(uuid, text, jsonb) from public, anon;
grant execute on function public.archer_points_tir(uuid, text), public.archer_points_tir_ecrire(uuid, text, jsonb) to authenticated;
