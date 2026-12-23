-- 51 : ADMIN séparée, phase 2 (V.1.10.142)
--  • Retours, demandes de stage, fil des partenaires et badges perso des archers de TOUS les carnets arrivent chez Dumoulin Archery (admin_uid()).
--    Ceux du carnet gmail y déménagent. Chaque archer retrouve ses retours et la réponse dans son espace, comme avant.
--  • ADMIN : badges, avantages, disciplines (campagne, run, fléchettes) et badge perso se règlent pour les archers de tous les carnets.
--  • Prévenir : numéros des archers qui ont l'appli (tous carnets), seulement pour l'administrateur.
--  • Documents : copie des documents et dossiers du carnet gmail chez Dumoulin Archery (sans les partages).

-- archers qui ont l'appli : on ajoute ce que règle l'ADMIN dans leur espace (badges, avantages, disciplines, badge perso)
create or replace function public.admin_archers() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'owner', d.owner, 'carnet', public.nom_carnet(d.owner),
      'prenom', d.data->>'prenom', 'nom', d.data->>'nom', 'clubIds', coalesce(d.data->'clubIds', '[]'::jsonb),
      'saisonsLicence', coalesce(d.data->'saisonsLicence', '[]'::jsonb), 'archive', d.data->'archive', 'actif', d.data->'actif', 'role', d.data->>'role',
      'demo', coalesce(d.data->'demo', 'false'::jsonb),
      'avatar', case when d.data->'avatar'->>'id' = 'img' then jsonb_build_object('id', 'img') end,
      'espace', (select coalesce(jsonb_object_agg(k, v), '{}'::jsonb) from jsonb_each(case when jsonb_typeof(d.data->'espace') = 'object' then d.data->'espace' else '{}'::jsonb end) e(k, v)
                 where k in ('badges', 'avantages', 'demandes', 'campagne', 'run', 'flechettes', 'badgeImg', 'badgeImgLe', 'badgeRefusLe')))
      order by d.data->>'nom', d.data->>'prenom')
    from docs d join coach c on c.uid = d.owner and c.actif
    where d.col = 'archers' and exists (select 1 from acces a where a.owner = d.owner and a.archer_id = d.id)), '[]'::jsonb);
end $$;

-- depuis l'ADMIN : profil fictif, et dans l'espace de l'archer seulement ce qui relève de Dumoulin Archery
create or replace function public.admin_archer_maj(p_owner uuid, p_archer text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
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
  update docs set data = d, updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer;
  return true;
end $$;

-- Prévenir : numéros des archers qui ont l'appli, pour l'administrateur seulement
create or replace function public.admin_tels() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'owner', d.owner, 'tel', coalesce(d.data->>'tel', ''), 'tel2', coalesce(d.data->>'tel2', '')))
    from docs d join coach c on c.uid = d.owner and c.actif
    where d.col = 'archers' and exists (select 1 from acces a where a.owner = d.owner and a.archer_id = d.id)), '[]'::jsonb);
end $$;

-- fonctions des archers : retours, fil et badge perso chez Dumoulin Archery
CREATE OR REPLACE FUNCTION public.archer_retour(p_owner uuid, p_archer text, p_type text, p_texte text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t text := btrim(coalesce(p_texte, '')); rid text;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_a_badge(p_owner, p_archer, array['testeur', 'partenaire']) then raise exception 'reserve aux testeurs et partenaires'; end if;
  if p_type not in ('bug', 'idee', 'stage') then raise exception 'type inconnu'; end if;
  if p_type = 'stage' and not public.archer_a_badge(p_owner, p_archer, array['partenaire']) then raise exception 'reserve aux partenaires'; end if;
  if length(t) < 3 then raise exception 'texte trop court'; end if;
  t := left(t, 2000);
  if (select count(*) from docs where owner = public.admin_uid() and col = 'retours' and data->>'archerId' = p_archer
      and updated_at > now() - interval '1 day') >= 30 then raise exception 'trop de retours aujourd''hui'; end if;
  rid := 'r' || replace(gen_random_uuid()::text, '-', '');
  insert into docs (owner, col, id, data) values (public.admin_uid(), 'retours', rid, jsonb_build_object(
    'archerId', p_archer, 'archerOwner', p_owner, 'type', p_type, 'texte', t, 'date', to_char(now() at time zone 'Europe/Paris', 'YYYY-MM-DD'),
    'createdAt', (extract(epoch from now()) * 1000)::bigint, 'statut', 'nouveau', 'reponse', ''));
  return rid;
end $function$;

CREATE OR REPLACE FUNCTION public.archer_mes_retours(p_owner uuid, p_archer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'type', data->>'type', 'texte', data->>'texte', 'date', data->>'date',
      'statut', coalesce(data->>'statut', 'nouveau'), 'reponse', coalesce(data->>'reponse', ''), 'reponseLe', data->>'reponseLe') order by (data->>'createdAt') desc nulls last)
    from (select * from docs where col = 'retours' and data->>'archerId' = p_archer
      and ((owner = p_owner and not data ? 'archerOwner') or (owner = public.admin_uid() and data->>'archerOwner' = p_owner::text)) order by (data->>'createdAt') desc nulls last limit 100) x), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.archer_fil(p_owner uuid, p_archer text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_a_badge(p_owner, p_archer, array['partenaire']) then raise exception 'reserve aux partenaires'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'auteur', data->>'auteur', 'nom', data->>'nom', 'texte', data->>'texte', 'createdAt', (data->>'createdAt')::bigint)
      order by (data->>'createdAt')::bigint)
    from (select * from docs where owner = public.admin_uid() and col = 'filPartenaires' and coalesce(data->>'createdAt', '') ~ '^[0-9]+$'
          order by (data->>'createdAt')::bigint desc limit 200) x), '[]'::jsonb);
end $function$;

CREATE OR REPLACE FUNCTION public.archer_fil_ecrire(p_owner uuid, p_archer text, p_texte text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t text := left(btrim(coalesce(p_texte, '')), 1500); ar jsonb; rid text;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not public.archer_a_badge(p_owner, p_archer, array['partenaire']) then raise exception 'reserve aux partenaires'; end if;
  if length(t) < 1 then raise exception 'message vide'; end if;
  if (select count(*) from docs where owner = public.admin_uid() and col = 'filPartenaires' and data->>'auteur' = p_archer and updated_at > now() - interval '1 day') >= 50 then
    raise exception 'trop de messages aujourd''hui'; end if;
  select data into ar from docs where owner = p_owner and col = 'archers' and id = p_archer;
  rid := 'f' || replace(gen_random_uuid()::text, '-', '');
  insert into docs (owner, col, id, data) values (public.admin_uid(), 'filPartenaires', rid, jsonb_build_object('auteur', p_archer, 'auteurOwner', p_owner,
    'nom', btrim(coalesce(ar->>'prenom', '') || ' ' || left(coalesce(ar->>'nom', ''), 1) || case when coalesce(ar->>'nom', '') <> '' then '.' else '' end),
    'texte', t, 'createdAt', (extract(epoch from now()) * 1000)::bigint));
  return rid;
end $function$;

CREATE OR REPLACE FUNCTION public.archer_badge_perso(p_owner uuid, p_archer text, p_img text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not (public.archer_avantage(p_owner, p_archer, array['partenaire'], 'perso') and public.archer_a_badge(p_owner, p_archer, array['partenaire'])) then
    raise exception 'reserve aux partenaires'; end if;
  if p_img is null or length(p_img) > 90000 or p_img !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' then raise exception 'image invalide'; end if;
  -- une seule proposition en attente par archer : la nouvelle remplace l'ancienne
  insert into docs(owner, col, id, data, updated_at) values (public.admin_uid(), 'badgesPerso', p_archer,
    jsonb_build_object('archerId', p_archer, 'archerOwner', p_owner, 'img', p_img, 'statut', 'attente', 'createdAt', (extract(epoch from now()) * 1000)::bigint), now())
  on conflict (owner, col, id) do update set data = excluded.data, updated_at = now();
  return p_archer;
end $function$;

-- déménagement (une seule fois) : retours, fil et badges perso du carnet gmail vers Dumoulin Archery
do $$
declare a uuid := public.admin_uid(); c uuid := 'b230ad12-4f48-4465-ace4-e481d9597a03';
begin
  if a is null or a = c then raise exception 'Lance d''abord le script 50'; end if;
  update docs set owner = a, data = data || jsonb_build_object('archerOwner', c), updated_at = now() where owner = c and col in ('retours', 'badgesPerso')
    and not exists (select 1 from docs x where x.owner = a and x.col = docs.col and x.id = docs.id);
  update docs set owner = a, data = case when data->>'auteur' = 'coach' then data else data || jsonb_build_object('auteurOwner', c) end, updated_at = now()
    where owner = c and col = 'filPartenaires' and not exists (select 1 from docs x where x.owner = a and x.col = 'filPartenaires' and x.id = docs.id);
end $$;

-- documents Dumoulin Archery : copie des documents et des dossiers du carnet gmail (sans leurs partages : tu repartages depuis l'ADMIN)
-- Le carnet gmail garde les siens. Les fichiers sont copiés ensuite depuis l'ADMIN (lecture permise le temps de la copie, retirée par le script 52).
do $$
declare a uuid := public.admin_uid(); c uuid := 'b230ad12-4f48-4465-ace4-e481d9597a03';
begin
  insert into docs (owner, col, id, data)
    select a, col, id, data - array['partageEnt', 'partageArchers', 'partageClubs', 'partageBadges', 'partageExclus', 'partageLe']
    from docs where owner = c and col in ('documents', 'dossiers')
  on conflict (owner, col, id) do nothing;
end $$;
drop policy if exists "copie admin depuis le carnet gmail" on storage.objects;
create policy "copie admin depuis le carnet gmail" on storage.objects for select to authenticated
  using (bucket_id = 'fichiers' and public.est_admin() and (storage.foldername(name))[1] = 'b230ad12-4f48-4465-ace4-e481d9597a03');

revoke all on function public.admin_tels() from public, anon;
grant execute on function public.admin_tels() to authenticated;
