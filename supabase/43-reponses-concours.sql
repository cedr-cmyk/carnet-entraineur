-- V.1.10.97 · Script 43 : l'archer dit s'il est inscrit à un concours (ou s'il s'est désinscrit), avec un commentaire
-- Les réponses sont rangées dans le carnet de l'entraîneur (docs, col = 'coDeclarations', id = 'dc_<concours>_<archer>') :
-- l'entraîneur les voit sur la page du concours et peut ajouter ou retirer l'archer en un clic.
-- L'archer ne peut répondre que pour un concours à venir (ou en cours) où il est inscrit, ou qui est dans son calendrier
-- (sa fédération et ses clubs, comme au script 42).

create or replace function public.archer_declarer_concours(p_owner uuid, p_archer text, p_concours text, p_statut text, p_commentaire text)
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
declare ar jsonb; c jsonb; feds jsonb; clubs jsonb; did text := 'dc_' || p_concours || '_' || p_archer;
  com text := left(trim(coalesce(p_commentaire, '')), 500); st text := coalesce(p_statut, '');
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then
    raise exception 'acces refuse';
  end if;
  select data into ar from docs where owner = p_owner and col = 'archers' and id = p_archer;
  select data into c from docs where owner = p_owner and col = 'concours' and id = p_concours;
  if c is null then raise exception 'concours introuvable'; end if;
  if coalesce(nullif(c->>'dateFin', ''), c->>'date') < to_char(current_date, 'YYYY-MM-DD') then raise exception 'concours passe'; end if;
  feds := case when jsonb_typeof(ar->'federations') = 'array' then ar->'federations' else '[]'::jsonb end;
  clubs := case when jsonb_typeof(ar->'clubIds') = 'array' then ar->'clubIds' else '[]'::jsonb end;
  if jsonb_typeof(c->'resultats'->p_archer) is distinct from 'object'
    and not ((coalesce(c->>'federation', '') = '' or jsonb_array_length(feds) = 0 or feds ? (c->>'federation'))
      and (jsonb_typeof(c->'clubIds') is distinct from 'array' or jsonb_array_length(c->'clubIds') = 0
        or exists (select 1 from jsonb_array_elements_text(c->'clubIds') x where clubs ? x))) then
    raise exception 'concours non propose';
  end if;
  if st not in ('', 'inscrit', 'desinscrit') then raise exception 'reponse invalide'; end if;
  if st = '' and com = '' then
    delete from docs where owner = p_owner and col = 'coDeclarations' and id = did; return;
  end if;
  insert into docs (owner, col, id, data, updated_at) values (p_owner, 'coDeclarations', did,
    jsonb_build_object('concoursId', p_concours, 'archerId', p_archer, 'statut', st, 'commentaire', com, 'at', extract(epoch from now()) * 1000), now())
    on conflict (owner, col, id) do update set data = excluded.data, updated_at = now();
end $$;

create or replace function public.archer_mes_declarations(p_owner uuid, p_archer text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then
    raise exception 'acces refuse';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('concoursId', data->>'concoursId', 'statut', data->>'statut', 'commentaire', data->>'commentaire', 'at', data->'at'))
    from docs where owner = p_owner and col = 'coDeclarations' and data->>'archerId' = p_archer), '[]'::jsonb);
end $$;

revoke all on function public.archer_declarer_concours(uuid, text, text, text, text) from public, anon;
revoke all on function public.archer_mes_declarations(uuid, text) from public, anon;
grant execute on function public.archer_declarer_concours(uuid, text, text, text, text) to authenticated;
grant execute on function public.archer_mes_declarations(uuid, text) to authenticated;

-- Les encadrants qui voient les concours voient aussi les réponses de leurs archers (lecture seule)
create or replace function public.enc_peut(p_owner uuid, p_col text, p_id text, p_data jsonb, p_ecrire boolean)
 returns boolean
 language plpgsql
 stable security definer
 set search_path to 'public'
as $function$
declare d jsonb; cl jsonb; s text; a text; voir_s boolean; noter_s boolean; voir_a boolean; modif_a boolean;
begin
  if auth.uid() is null or p_owner = auth.uid() then return false; end if;
  d := public.enc_droits(p_owner);
  if d is null then return false; end if;
  cl := case when jsonb_typeof(d->'clubs') = 'array' then d->'clubs' else '[]'::jsonb end;
  s := coalesce(d->>'seances', 'non'); a := coalesce(d->>'archers', 'non');
  voir_s := s in ('voir', 'noter'); noter_s := s = 'noter';
  voir_a := a in ('voir', 'modifier'); modif_a := a = 'modifier';
  if p_col = 'clubs' then return not p_ecrire and cl ? p_id;
  elsif p_col = 'parametres' then return not p_ecrire and p_id = 'general';
  -- documents : seulement ceux partagés à tous les archers ou à l'un de ses clubs ; dossiers et fiches séance en lecture
  elsif p_col = 'documents' then return not p_ecrire and (case when jsonb_typeof(p_data->'partageClubs') = 'array' then p_data->'partageClubs' else '[]'::jsonb end) ?| array(select jsonb_array_elements_text(cl) union select '*');
  elsif p_col in ('dossiers', 'fiches') then return not p_ecrire;
  elsif p_col = 'seances' then
    return coalesce(cl ? (p_data->>'clubId'), false) and (case when p_ecrire then noter_s else voir_s end);
  elsif p_col = 'reponses' then
    return not p_ecrire and voir_s and exists (select 1 from public.docs x where x.owner = p_owner and x.col = 'seances' and x.id = p_data->>'seanceId' and cl ? (x.data->>'clubId'));
  elsif p_col = 'archers' then
    return (case when p_ecrire then modif_a else (voir_a or voir_s) end)
      and exists (select 1 from jsonb_array_elements_text(case when jsonb_typeof(p_data->'clubIds') = 'array' then p_data->'clubIds' else '[]'::jsonb end) c where cl ? c);
  elsif p_col in ('carnetEntrees', 'evaluations') then
    return (case when p_ecrire then (modif_a or noter_s) else (voir_a or voir_s) end) and public.enc_archer_ok(p_owner, d, p_data->>'archerId');
  elsif p_col in ('carnets', 'attributions') then
    return (case when p_ecrire then modif_a else voir_a end) and public.enc_archer_ok(p_owner, d, p_data->>'archerId');
  -- V.1.10 (script 29) : matériel du club, selon le droit « Matériel » (l'entraîneur du club a « gérer »)
  elsif p_col = 'materiel' then
    return (case when p_ecrire then coalesce(d->>'materiel', '') = 'gerer' else coalesce(d->>'materiel', '') in ('voir', 'gerer') end)
      and coalesce(cl ? (p_data->>'clubId'), false);
  -- concours : selon le droit « Concours », et seulement ceux qu'il a créés ou où un archer de ses clubs est inscrit
  elsif p_col = 'concours' then
    return (case when p_ecrire then coalesce(d->>'concours', '') = 'gerer' else coalesce(d->>'concours', '') in ('voir', 'gerer') end)
      and (coalesce(p_data->>'creePar', '') = auth.uid()::text
        or exists (select 1 from jsonb_object_keys(case when jsonb_typeof(p_data->'resultats') = 'object' then p_data->'resultats' else '{}'::jsonb end) k where public.enc_archer_ok(p_owner, d, k)));
  -- V.1.10.97 (script 43) : réponses des archers aux concours, en lecture, pour ses archers
  elsif p_col = 'coDeclarations' then
    return not p_ecrire and coalesce(d->>'concours', '') in ('voir', 'gerer') and public.enc_archer_ok(p_owner, d, p_data->>'archerId');
  end if;
  return false;
end $function$;
