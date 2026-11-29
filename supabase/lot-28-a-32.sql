-- V.1.10 : scripts 28 à 32 regroupés en un seul (même contenu, dans l'ordre). Tu peux le lancer même si certains sont déjà passés : chacun peut être relancé sans risque.
-- 28 espace protégé · 29 entraîneurs de club (matériel) · 30 téléphone de l'archer · 31 inscriptions · 32 RGPD et fiche à compléter

-- ===================== 28-espace-protege.sql =====================
-- V.1.10 : sécurité. Seul l'entraîneur peut changer l'espace d'un archer (badges Testeur / Partenaire, avantages, options de test,
-- disciplines, modules ouverts…). Un encadrant qui a le droit « modifier les archers » peut toujours modifier la fiche
-- (nom, clubs, téléphone…), mais ce qu'il envoie dans « espace » est ignoré : l'espace reste comme avant.
-- Les actions de l'archer lui-même (demande d'accès, avatar…) passent par leurs fonctions habituelles et ne sont pas touchées.
-- À lancer une fois dans Supabase (SQL Editor), après le script 27. Peut être relancé sans risque.

create or replace function public.archers_espace_protege() returns trigger language plpgsql set search_path = public as $$
begin
  -- écriture directe depuis l'appli (rôle « authenticated ») par quelqu'un qui n'est pas le propriétaire du carnet = un encadrant
  if new.col = 'archers' and current_user = 'authenticated' and auth.uid() is distinct from new.owner then
    if tg_op = 'UPDATE' then
      if old.data ? 'espace' then new.data := jsonb_set(new.data, '{espace}', old.data->'espace');
      else new.data := new.data - 'espace'; end if;
    else
      new.data := new.data - 'espace';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.archers_espace_protege() from public, anon, authenticated;

drop trigger if exists archers_espace_protege on public.docs;
create trigger archers_espace_protege before insert or update on public.docs
  for each row execute function public.archers_espace_protege();

-- Petites fonctions internes (utilisées seulement par les autres fonctions du carnet) : personne ne doit pouvoir les appeler directement
-- depuis l'appli (Supabase les ouvre par défaut aux comptes connectés).
revoke all on function public.archer_a_badge(uuid, text, text[]) from public, anon, authenticated;
revoke all on function public.archer_points_ouverts(uuid, text) from public, anon, authenticated;
revoke all on function public.points_tir_liste(jsonb), public.points_tir_propre(jsonb) from public, anon, authenticated;

-- ===================== 29-entraineurs-club.sql =====================
-- V.1.10 : base des « entraîneurs de club ». Toi, tu es l'admin : accès à tout (tous les clubs, réglages, badges, options de test, comptes).
-- Un entraîneur de club est un accès donné dans Paramètres › Accès avec le rôle « Entraîneur du club » : il gère tout ce qui touche
-- ses clubs (séances et appel, fiches des archers, concours, matériel du club), sans voir les autres clubs ni tes réglages.
-- Ce script ajoute le droit « Matériel » (consulter / gérer le matériel de ses clubs) ; le reste des droits ne change pas.
-- L'espace des archers (badges, options de test, disciplines) reste réservé à l'admin (script 28).
-- À lancer une fois dans Supabase (SQL Editor), après le script 28. Peut être relancé sans risque.

create or replace function public.enc_peut(p_owner uuid, p_col text, p_id text, p_data jsonb, p_ecrire boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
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
  end if;
  return false;
end $$;


-- ===================== 30-telephone-archer.sql =====================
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

-- ===================== 31-inscriptions.sql =====================
-- V.1.10 : formulaire d'inscription des nouveaux archers, par club (lien ou QR code, sans compte).
--  • L'entraîneur ouvre le formulaire d'un club : la fiche du club reçoit inscription = { token, actif }.
--  • Le nouvel archer remplit la page inscription.html?c=<token> : sa demande arrive dans la collection « inscriptions » du carnet.
--  • L'entraîneur valide (la fiche de l'archer est créée, avec son code d'invitation) ou refuse.
-- À lancer une fois dans Supabase (SQL Editor), après le script 30. Peut être relancé sans risque.

-- le club d'un lien d'inscription ouvert (nom et fédérations seulement)
create or replace function public.inscription_club(p_token text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare c record;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9]{16,40}$' then return null; end if;
  select owner, id, data into c from docs where col = 'clubs' and data->'inscription'->>'token' = p_token and data->'inscription'->>'actif' = 'true' limit 1;
  if not found then return null; end if;
  return jsonb_build_object('nom', coalesce(c.data->>'nom', 'Club'),
    'federations', coalesce((select jsonb_agg(f) from jsonb_array_elements_text(case when jsonb_typeof(c.data->'federations') = 'array' then c.data->'federations' else '[]'::jsonb end) f where f in ('FFTA', 'UFOLEP')), '[]'::jsonb));
end $$;

-- envoyer une demande d'inscription (tout est vérifié et nettoyé ici)
create or replace function public.inscription_envoyer(p_token text, p_data jsonb) returns text language plpgsql security definer set search_path = public as $$
declare c record; d jsonb := coalesce(p_data, '{}'::jsonb); prenom text; nom text; naiss text; sexe text; tel text; tel2 text; mail text;
  arcs jsonb; feds jsonb; lic jsonb; rid text;
begin
  if coalesce(p_token, '') !~ '^[A-Za-z0-9]{16,40}$' then raise exception 'lien invalide'; end if;
  select owner, id, data into c from docs where col = 'clubs' and data->'inscription'->>'token' = p_token and data->'inscription'->>'actif' = 'true' limit 1;
  if not found then raise exception 'formulaire ferme'; end if;
  if jsonb_typeof(d) <> 'object' then raise exception 'donnees invalides'; end if;
  prenom := left(btrim(coalesce(d->>'prenom', '')), 60); nom := left(btrim(coalesce(d->>'nom', '')), 60);
  if length(prenom) < 1 or length(nom) < 1 then raise exception 'prenom et nom obligatoires'; end if;
  naiss := coalesce(d->>'naissance', ''); if naiss !~ '^(19|20)[0-9]{2}-[0-9]{2}-[0-9]{2}$' then naiss := ''; end if;
  sexe := case when d->>'sexe' in ('F', 'H') then d->>'sexe' else '' end;
  tel := btrim(coalesce(d->>'tel', '')); tel2 := btrim(coalesce(d->>'tel2', ''));
  if tel !~ '^[0-9 +.()-]{0,25}$' or tel2 !~ '^[0-9 +.()-]{0,25}$' then raise exception 'numero invalide'; end if;
  mail := left(btrim(coalesce(d->>'email', '')), 120); if mail <> '' and mail !~ '^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$' then raise exception 'adresse mail invalide'; end if;
  arcs := coalesce((select jsonb_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(d->'arcs') = 'array' then d->'arcs' else '[]'::jsonb end) x
    where x in ('Classique', 'Poulies', 'Barebow', 'Arc droit', 'Arc chasse')), '[]'::jsonb);
  feds := coalesce((select jsonb_agg(x) from jsonb_array_elements_text(case when jsonb_typeof(d->'federations') = 'array' then d->'federations' else '[]'::jsonb end) x
    where x in ('FFTA', 'UFOLEP')), '[]'::jsonb);
  lic := jsonb_build_object('FFTA', left(regexp_replace(coalesce(d->'licences'->>'FFTA', ''), '[^0-9A-Za-z]', '', 'g'), 20),
                            'UFOLEP', left(regexp_replace(coalesce(d->'licences'->>'UFOLEP', ''), '[^0-9A-Za-z]', '', 'g'), 20));
  -- pas plus de 30 demandes par jour et par club, et 200 en attente au total
  if coalesce(d->>'accord', '') = '' then raise exception 'accord manquant'; end if;
  if (select count(*) from docs where owner = c.owner and col = 'inscriptions' and data->>'clubId' = c.id and updated_at > now() - interval '1 day') >= 30
    or (select count(*) from docs where owner = c.owner and col = 'inscriptions' and coalesce(data->>'statut', '') = 'nouveau') >= 200 then
    raise exception 'trop de demandes, reessaie plus tard'; end if;
  rid := 'i' || replace(gen_random_uuid()::text, '-', '');
  insert into docs (owner, col, id, data) values (c.owner, 'inscriptions', rid, jsonb_build_object(
    'clubId', c.id, 'prenom', prenom, 'nom', nom, 'naissance', naiss, 'sexe', sexe, 'arcs', arcs, 'federations', feds, 'licences', lic,
    'tel', tel, 'tel2', tel2, 'email', mail,
    'accordLe', to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD'),
    'objectifs', left(btrim(coalesce(d->>'objectifs', '')), 1000),
    'statut', 'nouveau', 'createdAt', (extract(epoch from now()) * 1000)::bigint));
  return 'ok';
end $$;
revoke all on function public.inscription_club(text), public.inscription_envoyer(text, jsonb) from public;
grant execute on function public.inscription_club(text), public.inscription_envoyer(text, jsonb) to anon, authenticated;

-- ===================== 32-rgpd.sql =====================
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
