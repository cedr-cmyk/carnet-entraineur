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
