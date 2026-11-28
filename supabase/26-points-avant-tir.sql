-- V.1.10 : « Mes points à vérifier avant de tirer ».
--  • L'entraîneur écrit des points sur la fiche de l'archer (champ pointsTir de la fiche).
--  • L'archer ajoute les siens depuis ses paramètres (collection « pointsTirArcher », un document par archer, que l'entraîneur voit).
--  • L'archer les retrouve au début d'un run-archery (puis des autres disciplines).
--  • Option de test : réservée aux archers Testeur (et Partenaire) à qui l'entraîneur l'a cochée (★ Partenaires › Membres › Options de test).
-- À lancer une fois dans Supabase (SQL Editor), après le script 25. Peut être relancé sans risque. Ne change rien à ce qui existe.

-- option ouverte ? badge testeur ou partenaire, et espace.avantages.points = true
create or replace function public.archer_points_ouverts(p_owner uuid, p_archer text) returns boolean language sql stable security definer set search_path = public as $$
  select public.archer_a_badge(p_owner, p_archer, array['testeur', 'partenaire'])
    and exists (select 1 from docs where owner = p_owner and col = 'archers' and id = p_archer and data->'espace'->'avantages'->>'points' = 'true')
$$;
revoke all on function public.archer_points_ouverts(uuid, text) from public, anon;

create or replace function public.archer_points_tir(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c jsonb; a jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_points_ouverts(p_owner, p_archer) then return jsonb_build_object('coach', '[]'::jsonb, 'archer', '[]'::jsonb); end if;
  select case when jsonb_typeof(data->'pointsTir') = 'array' then data->'pointsTir' else '[]'::jsonb end into c from docs where owner = p_owner and col = 'archers' and id = p_archer;
  select case when jsonb_typeof(data->'points') = 'array' then data->'points' else '[]'::jsonb end into a from docs where owner = p_owner and col = 'pointsTirArcher' and id = p_archer;
  return jsonb_build_object('coach', coalesce(c, '[]'::jsonb), 'archer', coalesce(a, '[]'::jsonb));
end $$;

create or replace function public.archer_points_tir_ecrire(p_owner uuid, p_archer text, p_points jsonb) returns void language plpgsql security definer set search_path = public as $$
declare l jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_points_ouverts(p_owner, p_archer) then raise exception 'reserve aux testeurs'; end if;
  if jsonb_typeof(p_points) <> 'array' then raise exception 'liste attendue'; end if;
  select coalesce(jsonb_agg(left(btrim(x), 200)) filter (where btrim(x) <> ''), '[]'::jsonb) into l
    from (select x from jsonb_array_elements_text(p_points) with ordinality t(x, n) order by n limit 20) s;
  insert into docs (owner, col, id, data) values (p_owner, 'pointsTirArcher', p_archer,
      jsonb_build_object('archerId', p_archer, 'points', l, 'majLe', (extract(epoch from now()) * 1000)::bigint))
    on conflict (owner, col, id) do update set data = excluded.data, updated_at = now();
end $$;
revoke all on function public.archer_points_tir(uuid, text), public.archer_points_tir_ecrire(uuid, text, jsonb) from public, anon;
grant execute on function public.archer_points_tir(uuid, text), public.archer_points_tir_ecrire(uuid, text, jsonb) to authenticated;
