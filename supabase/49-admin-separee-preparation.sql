-- 49 : préparation de l'ADMIN séparée (V.1.10.141)
-- Tout ce qui est « Dumoulin Archery » est lu chez « le compte administrateur », quel qu'il soit (admin_uid()).
-- Tant que le compte administrateur ne change pas, rien ne change pour personne.
--  • Animations : peuvent réunir des archers de plusieurs carnets (data.ext = { idArcher: { o: carnet, p: prénom, n: nom, c: club } }).
--    Résultats dans l'espace de l'archer, page publique, saisie des chefs et fiches des règles suivent.
--  • ADMIN : liste des archers qui ont l'appli (tous carnets : nom, clubs, saisons, profil fictif, badges), et de leurs clubs.
--    Seuls « profil fictif » et « badges » se changent depuis l'ADMIN (admin_archer_maj).
--  • Thèmes : ceux réglés dans l'ADMIN valent pour tous les carnets et tous les archers.

create or replace function public.admin_uid() returns uuid
language sql stable security definer set search_path = public as $$
  select uid from coach where admin and actif order by cree_le limit 1
$$;

-- archers qui ont l'appli, dans tous les carnets actifs (sans leurs données personnelles)
create or replace function public.admin_archers() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'owner', d.owner, 'carnet', public.nom_carnet(d.owner),
      'prenom', d.data->>'prenom', 'nom', d.data->>'nom', 'clubIds', coalesce(d.data->'clubIds', '[]'::jsonb),
      'saisonsLicence', coalesce(d.data->'saisonsLicence', '[]'::jsonb), 'archive', d.data->'archive', 'actif', d.data->'actif', 'role', d.data->>'role',
      'demo', coalesce(d.data->'demo', 'false'::jsonb), 'espace', jsonb_build_object('badges', coalesce(d.data->'espace'->'badges', '{}'::jsonb)))
      order by d.data->>'nom', d.data->>'prenom')
    from docs d join coach c on c.uid = d.owner and c.actif
    where d.col = 'archers' and exists (select 1 from acces a where a.owner = d.owner and a.archer_id = d.id)), '[]'::jsonb);
end $$;

-- clubs des carnets qui ont des archers avec l'appli
create or replace function public.admin_clubs() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'owner', d.owner, 'carnet', public.nom_carnet(d.owner), 'nom', d.data->>'nom',
      'couleur', d.data->>'couleur', 'federation', d.data->>'federation', 'createdAt', d.data->'createdAt') order by d.data->>'nom')
    from docs d join coach c on c.uid = d.owner and c.actif
    where d.col = 'clubs' and exists (select 1 from acces a where a.owner = d.owner)), '[]'::jsonb);
end $$;

-- depuis l'ADMIN : seulement le profil fictif et les badges d'un archer qui a l'appli
create or replace function public.admin_archer_maj(p_owner uuid, p_archer text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if not exists (select 1 from acces where owner = p_owner and archer_id = p_archer) then raise exception 'archer sans compte'; end if;
  select data into d from docs where owner = p_owner and col = 'archers' and id = p_archer for update;
  if d is null then raise exception 'archer introuvable'; end if;
  if p_data ? 'demo' then d := jsonb_set(d, '{demo}', to_jsonb(coalesce((p_data->>'demo')::boolean, false))); end if;
  if jsonb_typeof(p_data->'espace'->'badges') = 'object' then
    d := jsonb_set(d, '{espace}', coalesce(d->'espace', '{}'::jsonb) || jsonb_build_object('badges', p_data->'espace'->'badges'));
  end if;
  update docs set data = d, updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer;
  return true;
end $$;

-- thèmes réglés dans l'ADMIN : pour les carnets de tous les entraîneurs
create or replace function public.fetes_admin() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('fetes', data->'fetes', 'fetesArchers', data->'fetesArchers', 'fetesMessage', data->'fetesMessage', 'fetesAnim', data->'fetesAnim')
    from docs where owner = public.admin_uid() and col = 'parametres' and id = 'general'), '{}'::jsonb)
$$;

-- images des thèmes : rangées chez l'administrateur, lisibles par tous les comptes connectés
create or replace function public.theme_peut_lire(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select split_part(p_name, '/', 2) <> '' and split_part(p_name, '/', 1) = public.admin_uid()::text and exists (
    select 1 from docs p where p.owner = public.admin_uid() and p.col = 'parametres' and p.id = 'general'
      and (split_part(p_name, '/', 2) in (coalesce(p.data#>>'{fetes,noel,image,assetId}', ''), coalesce(p.data#>>'{fetes,fetes,image,assetId}', ''))
        or (jsonb_typeof(p.data#>'{fetes,perso}') = 'array' and exists (select 1 from jsonb_array_elements(p.data#>'{fetes,perso}') t where t#>>'{image,assetId}' = split_part(p_name, '/', 2)))))
$$;

-- fonctions des animations et des thèmes, adaptées
CREATE OR REPLACE FUNCTION public.anim_public(p_token text, p_jeton text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare r record; e jsonb; c jsonb; jeux jsonb; eqs jsonb; parts jsonb; mon jsonb; cib jsonb; ess jsonb; sc boolean; grps jsonb;
begin
  if coalesce(length(p_token), 0) < 16 then return null; end if;
  select owner, id, data into r from docs where col = 'animations' and data->'lienPublic'->>'token' = p_token and data->'lienPublic'->>'actif' = 'true' limit 1;
  if not found then return null; end if;
  sc := coalesce(r.data->'lienPublic'->>'scores', 'true') <> 'false';
  if coalesce(length(p_jeton), 0) >= 16 then
    select q into e from jsonb_array_elements(coalesce(r.data->'equipes', '[]'::jsonb)) q where q->>'jeton' = p_jeton limit 1;
    if e is null then select q into c from jsonb_array_elements(coalesce(r.data->'cibles', '[]'::jsonb)) q where q->>'jeton' = p_jeton limit 1; end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', j->>'id', 'nom', j->>'nom', 'regle', coalesce(j->>'regle', ''),
      'zones', (select coalesce(jsonb_agg(jsonb_build_object('nom', z->>'nom') order by i), '[]'::jsonb) from jsonb_array_elements(coalesce(j->'zones', '[]'::jsonb)) with ordinality t(z, i)))), '[]'::jsonb)
    into jeux from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j;
  select coalesce(jsonb_agg(jsonb_build_object('id', q->>'id', 'nom', q->>'nom', 'membres', q->'membres', 'marqueur', q->>'marqueurId')), '[]'::jsonb)
    into eqs from jsonb_array_elements(coalesce(r.data->'equipes', '[]'::jsonb)) q where jsonb_array_length(coalesce(q->'membres', '[]'::jsonb)) > 0;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'groupe', p.grp,
      'nom', trim(coalesce(p.data->>'prenom', '') || ' ' || case when coalesce(p.data->>'nom', '') <> '' then left(p.data->>'nom', 1) || '.' else '' end),
      'scores', case when sc then (select coalesce(jsonb_object_agg(j->>'id', public.anim_points(r.data, p.id, j->>'id')), '{}'::jsonb) from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j) else '{}'::jsonb end)), '[]'::jsonb)
    into parts from (select a.id, a.data, 'Archers du club' as grp from docs a where a.owner = r.owner and a.col = 'archers' and not coalesce(r.data->'ext', '{}'::jsonb) ? a.id
                     union all select x.k, jsonb_build_object('prenom', x.v->>'p', 'nom', x.v->>'n'), coalesce(nullif(x.v->>'c', ''), 'Archers du club') from jsonb_each(coalesce(r.data->'ext', '{}'::jsonb)) x(k, v)
                     union all select g->>'id', g, coalesce(nullif(g->>'groupe', ''), 'Invités') from jsonb_array_elements(coalesce(r.data->'invites', '[]'::jsonb)) g where coalesce(g->>'id', '') <> '') p
    where coalesce(r.data->'participants', '[]'::jsonb) ? p.id;
  if e is not null then
    select coalesce(jsonb_object_agg(j->>'id', (select coalesce(jsonb_agg(jsonb_build_object('id', s->>'id', 'le', s->'le',
          'retenu', coalesce(r.data->'retenus'->(e->>'id')->>(j->>'id') = s->>'id', false),
          'choisi', coalesce(r.data->'choix'->(e->>'id')->>(j->>'id') = s->>'id', false), 'scores', coalesce(s->'scores', '{}'::jsonb)) order by k), '[]'::jsonb)
        from jsonb_array_elements(coalesce(r.data->'essais'->(e->>'id')->(j->>'id'), '[]'::jsonb)) with ordinality u(s, k))), '{}'::jsonb)
      into ess from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j;
    mon := jsonb_build_object('id', e->>'id', 'nom', e->>'nom', 'membres', coalesce(e->'membres', '[]'::jsonb), 'marqueur', e->>'marqueurId', 'essais', ess);
  end if;
  -- saisie par cible (sans équipe) : les flèches comptées de chacun, jeu par jeu
  if c is not null then
    cib := jsonb_build_object('id', c->>'id', 'nom', c->>'nom', 'membres', coalesce(c->'membres', '[]'::jsonb), 'marqueur', c->>'marqueurId',
      'scores', (select coalesce(jsonb_object_agg(m, coalesce(r.data->'scores'->m, '{}'::jsonb)), '{}'::jsonb) from jsonb_array_elements_text(coalesce(c->'membres', '[]'::jsonb)) m));
  end if;
  select coalesce(jsonb_agg(distinct g->>'groupe'), '[]'::jsonb) into grps from jsonb_array_elements(coalesce(r.data->'invites', '[]'::jsonb)) g where coalesce(g->>'groupe', '') <> '';
  return jsonb_build_object('nom', r.data->>'nom', 'date', r.data->>'date', 'lieu', r.data->>'lieu', 'regles', coalesce(r.data->>'regles', ''),
    'classement', coalesce(r.data->>'classement', 'true') <> 'false', 'scores', sc, 'saisie', coalesce(r.data->>'saisieChefs', 'true') <> 'false',
    'fleches', r.data->'fleches', 'jeux', jeux, 'equipes', eqs, 'participants', parts, 'monEquipe', mon, 'maCible', cib, 'equipeInconnue', p_jeton is not null and e is null and c is null,
    'inscription', coalesce(r.data->'lienPublic'->>'inscription', 'false') = 'true', 'groupes', grps);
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
  for r in select owner, id, data from docs where col = 'animations' and (owner = p_owner or (owner = public.admin_uid() and data->'ext'->p_archer->>'o' = p_owner::text)) order by data->>'date' desc loop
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
        'regleAsset', (select g.data->>'assetId' from docs g where g.owner = r.owner and g.col = 'documents' and g.id = j->>'regleDoc'),
        'regleType', (select g.data->>'contentType' from docs g where g.owner = r.owner and g.col = 'documents' and g.id = j->>'regleDoc'),
        'zones', (select coalesce(jsonb_agg(jsonb_build_object('nom', z->>'nom') order by i), '[]'::jsonb) from jsonb_array_elements(coalesce(j->'zones', '[]'::jsonb)) with ordinality t(z, i)))), '[]'::jsonb)
      into jeux from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j;
    select coalesce(jsonb_agg(jsonb_build_object('id', q->>'id', 'nom', q->>'nom', 'chefId', q->>'chefId', 'membres', q->'membres')), '[]'::jsonb)
      into eqs from jsonb_array_elements(coalesce(r.data->'equipes', '[]'::jsonb)) q where jsonb_array_length(coalesce(q->'membres', '[]'::jsonb)) > 0;
    -- participants : tous si l'animation est ouverte, sinon l'équipe du chef ; scores finaux seulement si ouverte
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'moi', p.id = p_archer,
        'nom', trim(coalesce(p.data->>'prenom', '') || ' ' || case when coalesce(p.data->>'nom', '') <> '' then left(p.data->>'nom', 1) || '.' else '' end),
        'scores', case when ouvert then (select coalesce(jsonb_object_agg(j->>'id', public.anim_points(r.data, p.id, j->>'id')), '{}'::jsonb) from jsonb_array_elements(coalesce(r.data->'jeux', '[]'::jsonb)) j) else '{}'::jsonb end)), '[]'::jsonb)
      into parts from (select a.id, a.data from docs a where a.owner = r.owner and a.col = 'archers' and not coalesce(r.data->'ext', '{}'::jsonb) ? a.id
          union all select x.k, jsonb_build_object('prenom', x.v->>'p', 'nom', x.v->>'n') from jsonb_each(coalesce(r.data->'ext', '{}'::jsonb)) x(k, v)) p
        where coalesce(r.data->'participants', '[]'::jsonb) ? p.id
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
      'reglesAsset', (select g.data->>'assetId' from docs g where g.owner = r.owner and g.col = 'documents' and g.id = r.data->>'reglesDoc'),
      'reglesType', (select g.data->>'contentType' from docs g where g.owner = r.owner and g.col = 'documents' and g.id = r.data->>'reglesDoc'), 'equipes', eqs, 'participants', parts, 'monEquipe', mon));
  end loop;
  return out;
end $function$;

CREATE OR REPLACE FUNCTION public.archer_anim_essai(p_owner uuid, p_archer text, p_anim text, p_jeu text, p_essai text, p_cible text, p_compte jsonb)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare o uuid; d jsonb; e jsonb; eid text; n int; l jsonb; nl jsonb := '[]'::jsonb; s jsonb; v jsonb; trouve boolean := false; nouv boolean := false;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  select owner, data into o, d from docs where col = 'animations' and id = p_anim and (owner = p_owner or (owner = public.admin_uid() and data->'ext'->p_archer->>'o' = p_owner::text)) for update;
  if d is null then raise exception 'animation introuvable'; end if;
  if coalesce(d->>'saisieChefs', 'true') = 'false' then raise exception 'saisie fermee'; end if;
  select q into e from jsonb_array_elements(coalesce(d->'equipes', '[]'::jsonb)) q where q->>'chefId' = p_archer limit 1;
  if e is null then raise exception 'pas chef d''equipe'; end if;
  eid := e->>'id';
  select jsonb_array_length(coalesce(j->'zones', '[]'::jsonb)) into n from jsonb_array_elements(coalesce(d->'jeux', '[]'::jsonb)) j where j->>'id' = p_jeu;
  if n is null then raise exception 'jeu introuvable'; end if;
  -- « garder cet essai » : le choix de l'équipe, que l'entraîneur valide ensuite
  if p_cible = '@garder' then
    if not exists (select 1 from jsonb_array_elements(coalesce(d->'essais'->eid->p_jeu, '[]'::jsonb)) q where q->>'id' = p_essai) then raise exception 'essai introuvable'; end if;
    update docs set data = jsonb_set(data, '{choix}', coalesce(data->'choix', '{}'::jsonb)
        || jsonb_build_object(eid, coalesce(data->'choix'->eid, '{}'::jsonb) || jsonb_build_object(p_jeu, p_essai))), updated_at = now()
      where owner = o and col = 'animations' and id = p_anim;
    return p_essai;
  end if;
  if p_cible is not null and not coalesce(e->'membres', '[]'::jsonb) ? p_cible then raise exception 'pas dans ton equipe'; end if;
  if p_compte is not null and jsonb_typeof(p_compte) = 'null' then p_compte := null; end if;
  if p_compte is not null then
    if jsonb_typeof(p_compte) <> 'array' or jsonb_array_length(p_compte) <> n then raise exception 'score invalide'; end if;
    for v in select * from jsonb_array_elements(p_compte) loop
      if jsonb_typeof(v) <> 'number' or (v#>>'{}')::numeric not between 0 and 99 or (v#>>'{}')::numeric <> trunc((v#>>'{}')::numeric) then raise exception 'score invalide'; end if;
    end loop;
    if jsonb_typeof(d->'fleches') = 'number' and (select sum((v2#>>'{}')::numeric) from jsonb_array_elements(p_compte) v2) > (d->>'fleches')::numeric then raise exception 'trop de fleches'; end if;
  end if;
  l := coalesce(d->'essais'->eid->p_jeu, '[]'::jsonb);
  if coalesce(p_essai, '') = '' then
    nouv := true; p_essai := 'k' || substr(md5(random()::text || clock_timestamp()::text), 1, 10);
    l := l || jsonb_build_array(jsonb_build_object('id', p_essai, 'le', (extract(epoch from now()) * 1000)::bigint, 'par', 'chef', 'scores', '{}'::jsonb));
  elsif d->'retenus'->eid->>p_jeu = p_essai then raise exception 'essai retenu';
  end if;
  for s in select * from jsonb_array_elements(l) loop
    if s->>'id' = p_essai then
      trouve := true;
      if not nouv and p_cible is null and p_compte is null then continue; end if; -- suppression de l'essai
      if p_cible is not null then
        s := jsonb_set(s, '{scores}', case when p_compte is null then coalesce(s->'scores', '{}'::jsonb) - p_cible
                                          else coalesce(s->'scores', '{}'::jsonb) || jsonb_build_object(p_cible, p_compte) end);
      end if;
    end if;
    nl := nl || jsonb_build_array(s);
  end loop;
  if not trouve then raise exception 'essai introuvable'; end if;
  update docs set data = jsonb_set(data, '{essais}', coalesce(data->'essais', '{}'::jsonb)
      || jsonb_build_object(eid, coalesce(data->'essais'->eid, '{}'::jsonb) || jsonb_build_object(p_jeu, nl))), updated_at = now()
    where owner = o and col = 'animations' and id = p_anim;
  -- essai supprimé : on oublie aussi le choix de l'équipe s'il le visait
  if not nouv and p_cible is null and p_compte is null then
    update docs set data = jsonb_set(data, array['choix', eid], coalesce(data->'choix'->eid, '{}'::jsonb) - p_jeu)
      where owner = o and col = 'animations' and id = p_anim and data->'choix'->eid->>p_jeu = p_essai;
  end if;
  return case when not nouv and p_cible is null and p_compte is null then null else p_essai end;
end $function$;

CREATE OR REPLACE FUNCTION public.anim_peut_lire(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from acces a
    join docs n on n.col = 'animations' and (n.owner = a.owner or (n.owner = public.admin_uid() and n.data->'ext'->a.archer_id->>'o' = a.owner::text))
    join docs d on d.owner = n.owner and d.col = 'documents' and d.data->>'assetId' = split_part(p_name, '/', 2) and split_part(p_name, '/', 2) <> ''
      and (d.id = n.data->>'reglesDoc' or exists (select 1 from jsonb_array_elements(coalesce(n.data->'jeux', '[]'::jsonb)) j where j->>'regleDoc' = d.id))
    where a.user_id = auth.uid() and n.owner::text = split_part(p_name, '/', 1)
      and (exists (select 1 from jsonb_array_elements(coalesce(n.data->'equipes', '[]'::jsonb)) e where e->>'chefId' = a.archer_id)
        or (public.anim_autorise(a.owner, a.archer_id)
            and ((n.data->>'partage' = 'true' and coalesce(n.data->'participants', '[]'::jsonb) ? a.archer_id)
              or exists (select 1 from jsonb_array_elements(coalesce(n.data->'equipes', '[]'::jsonb)) e where coalesce(e->'membres', '[]'::jsonb) ? a.archer_id)))))
$function$;

CREATE OR REPLACE FUNCTION public.archer_fetes(p_owner uuid, p_archer text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select case when not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then null else
    coalesce((select jsonb_build_object('fetes', case when data->'fetesArchers' = 'false'::jsonb then null else data->'fetes' end,
        'fetesMessage', coalesce(data->'fetesMessage', 'true'::jsonb) <> 'false'::jsonb, 'fetesAnim', coalesce(data->'fetesAnim', 'true'::jsonb) <> 'false'::jsonb)
      from docs where owner = public.admin_uid() and col = 'parametres' and id = 'general'), '{}'::jsonb) end
$function$;

revoke all on function public.admin_uid() from public, anon;
revoke all on function public.admin_archers() from public, anon;
revoke all on function public.admin_clubs() from public, anon;
revoke all on function public.admin_archer_maj(uuid, text, jsonb) from public, anon;
revoke all on function public.fetes_admin() from public, anon;
grant execute on function public.admin_uid() to authenticated;
grant execute on function public.admin_archers() to authenticated;
grant execute on function public.admin_clubs() to authenticated;
grant execute on function public.admin_archer_maj(uuid, text, jsonb) to authenticated;
grant execute on function public.fetes_admin() to authenticated;
