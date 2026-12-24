-- 54 : suite de la séparation de l'ADMIN (V.1.10.152)
--  • Un document partagé depuis l'ADMIN arrive chez les archers de tous les carnets.
--  • Une fiche Canva mise à jour dans l'ADMIN met à jour toute seule sa copie dans les carnets : un seul exemplaire à tenir à jour.
--  • Points à vérifier avant de tirer : lus et écrits depuis l'ADMIN.
--  • Code d'invitation : jamais créé vers le mauvais carnet.
--  • Bilan d'AG : les animations passées par l'appli sont lues par le carnet du club.
--  Peut être relancé sans risque.

-- 1. documents : espace de l'archer
CREATE OR REPLACE FUNCTION public.espace_archer(p_owner uuid, p_archer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ar jsonb; enc boolean; jour text := to_char(current_date, 'YYYY-MM-DD'); fin text := to_char(current_date + 42, 'YYYY-MM-DD');
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  select data || jsonb_build_object('_id', p_archer) into ar from docs where owner = p_owner and col = 'archers' and id = p_archer;
  enc := coalesce(ar->>'role', '') in ('encadrant', 'les-deux');
  return jsonb_build_object(
    'archer', jsonb_build_object('id', p_archer, 'prenom', ar->>'prenom', 'nom', ar->>'nom', 'arcs', ar->'arcs', 'clubIds', ar->'clubIds', 'federations', ar->'federations', 'role', coalesce(ar->>'role', 'archer'), 'avatar', ar->'avatar', 'espace', ar->'espace', 'naissance', ar->>'naissance'),
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', data->>'nom', 'couleur', data->>'couleur', 'lieu', data->>'lieu'))
      from docs where owner = p_owner and col = 'clubs' and coalesce(ar->'clubIds', '[]'::jsonb) ? id), '[]'::jsonb),
    'entrees', coalesce((select jsonb_agg(data || jsonb_build_object('id', id)) from docs
      where owner = p_owner and col = 'carnetEntrees' and data->>'archerId' = p_archer), '[]'::jsonb),
    'carnets', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'saison', data->>'saison', 'objectifs', data->'objectifs', 'dates', data->'dates')) from docs
      where owner = p_owner and col = 'carnets' and data->>'archerId' = p_archer), '[]'::jsonb),
    'concours', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nom', data->>'nom', 'lieu', data->>'lieu', 'date', data->>'date', 'dateFin', data->>'dateFin',
        'types', data->'types', 'federation', data->>'federation', 'resultat', data->'resultats'->p_archer,
        'classements', coalesce((select jsonb_agg(jsonb_build_object('id', k->>'id', 'nom', k->>'nom', 'assetId', k->>'assetId', 'taille', k->'taille'))
          from jsonb_array_elements(case when jsonb_typeof(data->'classements') = 'array' then data->'classements' else '[]'::jsonb end) k), '[]'::jsonb))) from docs
      where owner = p_owner and col = 'concours' and jsonb_typeof(data->'resultats'->p_archer) = 'object'), '[]'::jsonb),
    'exercices', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'remarque', t.data->>'remarque', 'fait', t.data->'fait', 'seanceId', t.data->>'seanceId',
        'date', s.data->>'date', 'createdAt', t.data->'createdAt',
        'document', case when d.id is null then null else jsonb_build_object('id', d.id, 'titre', d.data->>'titre', 'description', d.data->>'description',
          'assetId', d.data->>'assetId', 'contentType', d.data->>'contentType', 'nomFichier', d.data->>'nomFichier', 'video', d.data->>'video') end))
      from docs t
      left join docs d on d.owner = t.owner and d.col = 'documents' and d.id = t.data->>'documentId'
      left join docs s on s.owner = t.owner and s.col = 'seances' and s.id = t.data->>'seanceId'
      where t.owner = p_owner and t.col = 'attributions' and t.data->>'archerId' = p_archer and t.data->>'visible' = 'true'), '[]'::jsonb),
    -- mots libres de l'entraîneur (V.1.8) : l'archer répond ou archive
    'mots', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'date', data->>'date', 'texte', data->>'texte', 'reponse', coalesce(data->>'reponse', ''), 'reponseLe', data->'reponseLe',
        'archive', coalesce(data->>'archive', 'false') = 'true') order by data->>'date' desc) from docs
      where owner = p_owner and col = 'mots' and data->>'archerId' = p_archer), '[]'::jsonb),
    'evaluations', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'date', data->>'date', 'notes', data->'notes', 'observation', data->>'observation')) from docs
      where owner = p_owner and col = 'evaluations' and data->>'archerId' = p_archer and data->>'partage' = 'true'), '[]'::jsonb),
    -- réglages des profils choisis par l'entraîneur (Paramètres › Espace archers)
    'reglagesEspace', coalesce((select jsonb_build_object('profils', data->'profils', 'age', data->'profilAge', 'defaut', data->'profilDefaut', 'noms', data->'profilNoms',
        'perso', data->'profilsPerso', 'regles', data->'reglesAuto', 'sinon', data->'profilSinon', 'archives', data->'saisonsArchivees',
        'fetes', case when data->'fetesArchers' = 'false'::jsonb then null else data->'fetes' end, 'fetesMessage', coalesce(data->'fetesMessage', 'true'::jsonb) <> 'false'::jsonb, 'fetesAnim', coalesce(data->'fetesAnim', 'true'::jsonb) <> 'false'::jsonb,
        -- valeurs proposées pour un nouveau tir (Paramètres › Séances), par fédération
        'tir', jsonb_build_object('base', jsonb_build_object('distance', data->'distance', 'blason', data->'blason', 'fpv', data->'fpv', 'nbVolees', data->'nbVolees'), 'fed', data->'fed')) from docs
      where owner = p_owner and col = 'parametres' and id = 'general'), '{}'::jsonb),
    -- séances du club où l'archer a été pointé présent (journal, sans compteur), avec les titres des fiches travaillées
    'seances', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'date', s.data->>'date', 'heure', s.data->>'heure', 'groupe', s.data->>'groupe', 'theme', s.data->>'theme',
        'lieu', s.data->>'lieu', 'clubId', s.data->>'clubId',
        'exercices', coalesce((select jsonb_agg(d.data->>'titre') from jsonb_array_elements_text(case when jsonb_typeof(s.data->'exercices') = 'array' then s.data->'exercices' else '[]'::jsonb end) x
          join docs d on d.owner = s.owner and d.col = 'documents' and d.id = x), '[]'::jsonb)) order by s.data->>'date' desc)
      from docs s where s.owner = p_owner and s.col = 'seances' and jsonb_typeof(s.data->'presents') = 'array' and s.data->'presents' ? p_archer
        and s.data->>'date' <= to_char(current_date, 'YYYY-MM-DD')), '[]'::jsonb),
    -- infos importantes du club (sans club coché = tous les clubs), tant qu'elles ne sont pas expirées
    'annonces', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'titre', data->>'titre', 'texte', data->>'texte', 'date', data->>'date', 'jusquau', data->>'jusquau', 'clubIds', data->'clubIds', 'important', data->'important'))
      from docs where owner = p_owner and col = 'annonces' and (coalesce(data->>'jusquau', '') = '' or data->>'jusquau' >= jour) and coalesce(data->>'publieLe', '') <= jour
        and (jsonb_typeof(data->'clubIds') is distinct from 'array' or jsonb_array_length(data->'clubIds') = 0
          or exists (select 1 from jsonb_array_elements_text(data->'clubIds') x where coalesce(ar->'clubIds', '[]'::jsonb) ? x))), '[]'::jsonb),
    -- documents partagés avec tout le club (calendrier des concours, règlement…)
    'documents', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'titre', data->>'titre', 'description', data->>'description', 'assetId', data->>'assetId',
        'contentType', data->>'contentType', 'nomFichier', data->>'nomFichier', 'video', data->>'video', 'partageLe', data->'partageLe'))
      from docs k where col = 'documents' and doc_partage_archer(data, ar->'clubIds', p_archer)
        -- script 54 : ceux de son carnet, et ceux que Dumoulin Archery partage depuis l'ADMIN (qui remplacent la copie du carnet)
        and (owner = public.admin_uid()
          or (owner = p_owner and not exists (select 1 from docs x where x.owner = public.admin_uid() and x.col = 'documents' and x.id = k.id
            and doc_partage_archer(x.data, ar->'clubIds', p_archer))))), '[]'::jsonb),
    -- entraînements proposés des 6 prochaines semaines, avec la réponse de l'archer ; les encadrants voient aussi qui vient
    'entrainements', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'date', s.data->>'date', 'heure', s.data->>'heure', 'groupe', s.data->>'groupe',
        'theme', s.data->>'theme', 'lieu', s.data->>'lieu', 'clubId', s.data->>'clubId', 'public', s.data->>'public',
        'reponse', (select r.data->>'reponse' from docs r where r.owner = p_owner and r.col = 'reponses' and r.id = 'r_' || s.id || '_' || p_archer),
        'presents', case when enc then coalesce((select jsonb_agg(trim(coalesce(a.data->>'prenom', '') || ' ' || coalesce(a.data->>'nom', '')) order by a.data->>'nom', a.data->>'prenom')
          from docs r join docs a on a.owner = r.owner and a.col = 'archers' and a.id = r.data->>'archerId'
          where r.owner = p_owner and r.col = 'reponses' and r.data->>'seanceId' = s.id and r.data->>'reponse' = 'present'), '[]'::jsonb) end,
        'absents', case when enc then coalesce((select jsonb_agg(trim(coalesce(a.data->>'prenom', '') || ' ' || coalesce(a.data->>'nom', '')) order by a.data->>'nom', a.data->>'prenom')
          from docs r join docs a on a.owner = r.owner and a.col = 'archers' and a.id = r.data->>'archerId'
          where r.owner = p_owner and r.col = 'reponses' and r.data->>'seanceId' = s.id and r.data->>'reponse' = 'absent'), '[]'::jsonb) end,
        -- parmi les présents, ceux qui encadrent ; et combien de personnes concernées n'ont pas encore répondu
        'presentsEnc', case when enc then coalesce((select jsonb_agg(trim(coalesce(a.data->>'prenom', '') || ' ' || coalesce(a.data->>'nom', '')))
          from docs r join docs a on a.owner = r.owner and a.col = 'archers' and a.id = r.data->>'archerId'
          where r.owner = p_owner and r.col = 'reponses' and r.data->>'seanceId' = s.id and r.data->>'reponse' = 'present' and coalesce(a.data->>'role', '') in ('encadrant', 'les-deux')), '[]'::jsonb) end,
        'sansReponse', case when enc then (select count(*) from docs a where a.owner = p_owner and a.col = 'archers' and coalesce(a.data->>'actif', '') <> 'false' and seance_pour(s.data, a.data)
          and not exists (select 1 from docs r where r.owner = p_owner and r.col = 'reponses' and r.id = 'r_' || s.id || '_' || a.id)) end)
        order by s.data->>'date', s.data->>'heure')
      from docs s where s.owner = p_owner and s.col = 'seances' and seance_pour(s.data, ar) and s.data->>'date' >= jour and s.data->>'date' <= fin), '[]'::jsonb));
end $function$;

-- 2. fiches Canva : la copie rangée dans un carnet suit celle de l'ADMIN
create or replace function public.canva_copies() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.col = 'documents' and new.owner = public.admin_uid() and new.data->'canva'->>'designId' is not null and coalesce(new.data->>'assetId', '') <> '' then
    update docs set data = data || jsonb_strip_nulls(jsonb_build_object('assetId', new.data->'assetId', 'titre', new.data->'titre', 'nomFichier', new.data->'nomFichier',
        'contentType', new.data->'contentType', 'taille', new.data->'taille', 'canva', new.data->'canva', 'updatedAt', new.data->'updatedAt')), updated_at = now()
      where owner <> new.owner and col = 'documents' and id = new.id
        and data->'canva'->>'designId' = new.data->'canva'->>'designId' and data->>'assetId' is distinct from new.data->>'assetId';
  end if;
  return null;
end $$;
revoke all on function public.canva_copies() from public, anon, authenticated;
drop trigger if exists canva_copies on public.docs;
create trigger canva_copies after insert or update on public.docs for each row when (new.col = 'documents') execute function public.canva_copies();

-- 3. fichiers de l'ADMIN : lisibles par l'archer à qui le document est partagé, et par le carnet qui en a la copie Canva
create or replace function public.admin_doc_peut_lire(p_name text) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and split_part(p_name, '/', 2) <> '' and split_part(p_name, '/', 1) = public.admin_uid()::text and (
    exists (select 1 from acces a
      join docs ar on ar.owner = a.owner and ar.col = 'archers' and ar.id = a.archer_id
      join docs d on d.owner = public.admin_uid() and d.col = 'documents' and d.data->>'assetId' = split_part(p_name, '/', 2)
      where a.user_id = auth.uid() and public.doc_partage_archer(d.data, ar.data->'clubIds', a.archer_id))
    or exists (select 1 from docs d
      join docs k on k.col = 'documents' and k.id = d.id and k.owner <> d.owner and k.data->>'assetId' = d.data->>'assetId'
      where d.owner = public.admin_uid() and d.col = 'documents' and d.data->'canva'->>'designId' is not null and d.data->>'assetId' = split_part(p_name, '/', 2)
        and (k.owner = auth.uid()
          or exists (select 1 from encadrants e where e.uid = auth.uid() and e.actif and e.owner = k.owner)
          or exists (select 1 from acces a join docs ar on ar.owner = a.owner and ar.col = 'archers' and ar.id = a.archer_id
            where a.user_id = auth.uid() and a.owner = k.owner
              and (public.doc_partage_archer(k.data, ar.data->'clubIds', a.archer_id)
                or exists (select 1 from docs t where t.owner = k.owner and t.col = 'attributions' and t.data->>'archerId' = a.archer_id
                  and t.data->>'visible' = 'true' and t.data->>'documentId' = k.id))))))
$$;
revoke all on function public.admin_doc_peut_lire(text) from public, anon;
grant execute on function public.admin_doc_peut_lire(text) to authenticated;
drop policy if exists "documents de Dumoulin Archery" on storage.objects;
create policy "documents de Dumoulin Archery" on storage.objects for select to authenticated
  using (bucket_id = 'fichiers' and public.admin_doc_peut_lire(name));

-- les copies déjà en retard sont mises à jour tout de suite
update docs k set data = k.data || jsonb_strip_nulls(jsonb_build_object('assetId', d.data->'assetId', 'titre', d.data->'titre', 'nomFichier', d.data->'nomFichier',
    'contentType', d.data->'contentType', 'taille', d.data->'taille', 'canva', d.data->'canva', 'updatedAt', d.data->'updatedAt')), updated_at = now()
  from docs d where d.owner = public.admin_uid() and d.col = 'documents' and coalesce(d.data->>'assetId', '') <> ''
    and k.col = 'documents' and k.id = d.id and k.owner <> d.owner
    and k.data->'canva'->>'designId' = d.data->'canva'->>'designId' and k.data->>'assetId' is distinct from d.data->>'assetId';

-- 4. points à vérifier avant de tirer, depuis l'ADMIN
CREATE OR REPLACE FUNCTION public.admin_archers()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'owner', d.owner, 'carnet', public.nom_carnet(d.owner),
      'prenom', d.data->>'prenom', 'nom', d.data->>'nom', 'clubIds', coalesce(d.data->'clubIds', '[]'::jsonb),
      'saisonsLicence', coalesce(d.data->'saisonsLicence', '[]'::jsonb), 'archive', d.data->'archive', 'actif', d.data->'actif', 'role', d.data->>'role',
      'demo', coalesce(d.data->'demo', 'false'::jsonb),
      'avatar', case when d.data->'avatar'->>'id' = 'img' then jsonb_build_object('id', 'img') end,
      -- script 54 : points à vérifier avant de tirer (option de test), écrits depuis l'ADMIN
      'pointsTir', case when public.archer_points_ouverts(d.owner, d.id) then d.data->'pointsTir' end,
      'pointsArcher', case when public.archer_points_ouverts(d.owner, d.id) then (select t.data->'points' from docs t where t.owner = d.owner and t.col = 'pointsTirArcher' and t.id = d.id) end,
      'espace', (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(case when jsonb_typeof(d.data->'espace') = 'object' then d.data->'espace' else '{}'::jsonb end) e(k, v)
                 where k in ('badges', 'avantages', 'demandes', 'campagne', 'run', 'flechettes', 'badgeImg', 'badgeImgLe', 'badgeRefusLe')))
      order by d.data->>'nom', d.data->>'prenom')
    from docs d join coach c on c.uid = d.owner and c.actif
    where d.col = 'archers' and exists (select 1 from acces a where a.owner = d.owner and a.archer_id = d.id)), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.admin_archer_maj(p_owner uuid, p_archer text, p_data jsonb)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare d jsonb; e jsonb; k text;
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if not exists (select 1 from acces where owner = p_owner and archer_id = p_archer) then raise exception 'archer sans compte'; end if;
  select data into d from docs where owner = p_owner and col = 'archers' and id = p_archer for update;
  if d is null then raise exception 'archer introuvable'; end if;
  if p_data ? 'demo' then d := jsonb_set(d, '{demo}', to_jsonb(coalesce((p_data->>'demo')::boolean, false))); end if;
  if jsonb_typeof(p_data->'espace') = 'object' then
    e := case when jsonb_typeof(d->'espace') = 'object' then d->'espace' else '{}'::jsonb end;
    foreach k in array array['badges', 'avantages', 'demandes', 'campagne', 'run', 'flechettes', 'badgeImg', 'badgeImgLe', 'badgeRefusLe'] loop
      if p_data->'espace' ? k then e := jsonb_set(e, array[k], p_data->'espace'->k); end if;
    end loop;
    d := jsonb_set(d, '{espace}', e);
  end if;
  -- badge perso retiré : l'avatar « image » de l'archer est retiré aussi
  if p_data ? 'avatar' and jsonb_typeof(p_data->'avatar') = 'null' and d->'avatar'->>'id' = 'img' then d := d - 'avatar'; end if;
  -- script 54 : points à vérifier avant de tirer
  if p_data ? 'pointsTir' and jsonb_typeof(p_data->'pointsTir') in ('array', 'object') then
    if length((p_data->'pointsTir')::text) > 20000 then raise exception 'texte trop long'; end if;
    d := jsonb_set(d, '{pointsTir}', p_data->'pointsTir');
  end if;
  update docs set data = d, updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer;
  return true;
end $function$;

-- 5. code d'invitation
CREATE OR REPLACE FUNCTION public.creer_invitation(p_archer text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare c text;
begin
  if not est_coach() then raise exception 'reserve a l''entraineur'; end if;
  -- script 54 : jamais de code vers le mauvais carnet
  if exists (select 1 from docs where col = 'archers' and id = p_archer and owner <> auth.uid())
    and not exists (select 1 from docs where col = 'archers' and id = p_archer and owner = auth.uid()) then
    raise exception 'cet archer est dans le carnet d''un autre entraineur'; end if;
  c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
  insert into invitations (code, owner, archer_id) values (c, auth.uid(), p_archer);
  return c;
end $function$;

-- 6. bilan d'AG : animations de l'ADMIN qui concernent ce carnet (son club organise, ou un de ses archers y était)
create or replace function public.carnet_animations() returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.est_coach() then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'nom', n.data->>'nom', 'date', n.data->>'date', 'clubId', coalesce(n.data->>'clubId', ''),
      'participants', (select coalesce(jsonb_agg(p), '[]'::jsonb) from jsonb_array_elements_text(case when jsonb_typeof(n.data->'participants') = 'array' then n.data->'participants' else '[]'::jsonb end) p
        where exists (select 1 from docs ar where ar.owner = auth.uid() and ar.col = 'archers' and ar.id = p)),
      'nb', case when jsonb_typeof(n.data->'participants') = 'array' then jsonb_array_length(n.data->'participants') else 0 end,
      'public', case when jsonb_typeof(n.data->'invites') = 'array' then jsonb_array_length(n.data->'invites') else 0 end) order by n.data->>'date')
    from docs n where n.owner = public.admin_uid() and n.owner <> auth.uid() and n.col = 'animations'
      and (exists (select 1 from docs k where k.owner = auth.uid() and k.col = 'clubs' and k.id = n.data->>'clubId')
        or exists (select 1 from docs ar where ar.owner = auth.uid() and ar.col = 'archers' and jsonb_typeof(n.data->'participants') = 'array' and n.data->'participants' ? ar.id))), '[]'::jsonb);
end $$;
revoke all on function public.carnet_animations() from public, anon;
grant execute on function public.carnet_animations() to authenticated;
