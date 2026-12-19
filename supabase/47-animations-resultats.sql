-- V.1.10.125 : animations plus simples
-- 1) Le score d'une équipe compte dès les tirs : partie validée par l'entraîneur, sinon partie choisie par l'équipe, sinon la seule partie remplie.
-- 2) Un archer participant voit ses résultats (et le classement) dans son espace dès que l'animation est « ouverte aux archers participants »,
--    même si l'onglet Animations ne lui est pas ouvert.

CREATE OR REPLACE FUNCTION public.anim_compte(d jsonb, x text, j text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
declare eid text; l jsonb; r text; c jsonb; n int;
begin
  select e->>'id' into eid from jsonb_array_elements(coalesce(d->'equipes', '[]'::jsonb)) e where coalesce(e->'membres', '[]'::jsonb) ? x limit 1;
  if eid is null then return d->'scores'->x->j; end if;
  l := coalesce(d->'essais'->eid->j, '[]'::jsonb);
  if jsonb_array_length(l) = 0 then return d->'scores'->x->j; end if;
  -- 1) la partie validée par l'entraîneur
  r := d->'retenus'->eid->>j;
  if r is not null and exists (select 1 from jsonb_array_elements(l) s where s->>'id' = r) then
    select s->'scores'->x into c from jsonb_array_elements(l) s where s->>'id' = r; return c;
  end if;
  -- 2) la partie choisie par l'équipe
  r := d->'choix'->eid->>j;
  if r is not null and exists (select 1 from jsonb_array_elements(l) s where s->>'id' = r) then
    select s->'scores'->x into c from jsonb_array_elements(l) s where s->>'id' = r; return c;
  end if;
  -- 3) la seule partie remplie (V.1.10.124 : le classement suit dès les tirs)
  select count(*) into n from jsonb_array_elements(l) s where jsonb_typeof(s->'scores') = 'object' and s->'scores' <> '{}'::jsonb;
  if n = 1 then
    select s->'scores'->x into c from jsonb_array_elements(l) s where jsonb_typeof(s->'scores') = 'object' and s->'scores' <> '{}'::jsonb; return c;
  end if;
  return null;
end $function$;

CREATE OR REPLACE FUNCTION public.archer_animations(p_owner uuid, p_archer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; e jsonb; jeux jsonb; eqs jsonb; parts jsonb; mon jsonb; ess jsonb; out jsonb := '[]'::jsonb; ouvert boolean; autorise boolean;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  -- sans l'onglet Animations autorisé, seul le chef d'équipe reçoit son animation (sa saisie, sans résultats)
  autorise := coalesce(public.anim_autorise(p_owner, p_archer), false);
  for r in select id, data from docs where owner = p_owner and col = 'animations' order by data->>'date' desc loop
    -- V.1.10.125 : une animation ouverte aux participants montre leurs résultats à chacun, même sans l'onglet Animations
    ouvert := coalesce(r.data->>'partage', 'false') = 'true';
    e := null;
    select q into e from jsonb_array_elements(coalesce(r.data->'equipes', '[]'::jsonb)) q where q->>'chefId' = p_archer limit 1;
    -- un archer autorisé voit aussi les parties de son équipe (en lecture)
    if e is null and autorise then
      select q into e from jsonb_array_elements(coalesce(r.data->'equipes', '[]'::jsonb)) q where coalesce(q->'membres', '[]'::jsonb) ? p_archer limit 1;
    end if;
    if not ((ouvert and coalesce(r.data->'participants', '[]'::jsonb) ? p_archer) or e is not null) then continue; end if;
    -- jeux sans les points
    select coalesce(jsonb_agg(jsonb_build_object('id', j->>'id', 'nom', j->>'nom', 'regle', coalesce(j->>'regle', ''),
        'regleAsset', (select g.data->>'assetId' from docs g where g.owner = p_owner and g.col = 'documents' and g.id = j->>'regleDoc'),
        'regleType', (select g.data->>'contentType' from docs g where g.owner = p_owner and g.col = 'documents' and g.id = j->>'regleDoc'),
        'zones', (select coalesce(jsonb_agg(jsonb_build_object('nom', z->>'nom') order by i), '[]'::jsonb) from jsonb_array_elements(coalesce(j->'zones', '[]'::jsonb)) with ordinality t(z, i)))), '[]'::jsonb)
      into jeux from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j;
    select coalesce(jsonb_agg(jsonb_build_object('id', q->>'id', 'nom', q->>'nom', 'chefId', q->>'chefId', 'membres', q->'membres')), '[]'::jsonb)
      into eqs from jsonb_array_elements(coalesce(r.data->'equipes', '[]'::jsonb)) q where jsonb_array_length(coalesce(q->'membres', '[]'::jsonb)) > 0;
    -- participants : tous si l'animation est ouverte, sinon l'équipe du chef ; scores finaux seulement si ouverte
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'moi', p.id = p_archer,
        'nom', trim(coalesce(p.data->>'prenom', '') || ' ' || case when coalesce(p.data->>'nom', '') <> '' then left(p.data->>'nom', 1) || '.' else '' end),
        'scores', case when ouvert then (select coalesce(jsonb_object_agg(j->>'id', public.anim_points(r.data, p.id, j->>'id')), '{}'::jsonb) from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j) else '{}'::jsonb end)), '[]'::jsonb)
      into parts from docs p where p.owner = p_owner and p.col = 'archers' and coalesce(r.data->'participants', '[]'::jsonb) ? p.id
        and (ouvert or (e is not null and coalesce(e->'membres', '[]'::jsonb) ? p.id));
    mon := null;
    if e is not null then
      select coalesce(jsonb_object_agg(j->>'id', (select coalesce(jsonb_agg(jsonb_build_object('id', s->>'id', 'le', s->'le',
            'retenu', coalesce(r.data->'retenus'->(e->>'id')->>(j->>'id') = s->>'id', false),
            'choisi', coalesce(r.data->'choix'->(e->>'id')->>(j->>'id') = s->>'id', false), 'scores', coalesce(s->'scores', '{}'::jsonb)) order by k), '[]'::jsonb)
          from jsonb_array_elements(coalesce(r.data->'essais'->(e->>'id')->(j->>'id'), '[]'::jsonb)) with ordinality u(s, k))), '{}'::jsonb)
        into ess from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j;
      mon := jsonb_build_object('id', e->>'id', 'nom', e->>'nom', 'membres', coalesce(e->'membres', '[]'::jsonb), 'chef', e->>'chefId' = p_archer, 'essais', ess);
    end if;
    out := out || jsonb_build_array(jsonb_build_object('id', r.id, 'nom', r.data->>'nom', 'date', r.data->>'date', 'lieu', r.data->>'lieu',
      'classement', coalesce(r.data->>'classement', 'true') <> 'false', 'partage', ouvert, 'saisie', coalesce(r.data->>'saisieChefs', 'true') <> 'false',
      'fleches', r.data->'fleches', 'jeux', jeux, 'regles', coalesce(r.data->>'regles', ''),
      'reglesAsset', (select g.data->>'assetId' from docs g where g.owner = p_owner and g.col = 'documents' and g.id = r.data->>'reglesDoc'),
      'reglesType', (select g.data->>'contentType' from docs g where g.owner = p_owner and g.col = 'documents' and g.id = r.data->>'reglesDoc'), 'equipes', eqs, 'participants', parts, 'monEquipe', mon));
  end loop;
  return out;
end $function$;

revoke execute on function public.archer_animations(uuid, text) from public, anon;
grant execute on function public.archer_animations(uuid, text) to authenticated;
