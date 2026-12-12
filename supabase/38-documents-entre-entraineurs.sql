-- =====================================================================
-- 38-documents-entre-entraineurs.sql  ·  Carnet d'entraînement V.1.10.83 (essai)
-- Partage de documents entre entraîneurs. Sur chaque document, celui qui le
-- dépose choisit : personne (par défaut), certains entraîneurs, ou tous ; et
-- s'il autorise les autres à le donner à leurs archers.
-- Réglage rangé dans le document : data.partageEnt = { mode: "aucun" | "certains" | "tous",
--   uids: [id des entraîneurs], redistribuer: true | false }
-- À lancer après le script 36. Compatible avec le carnet de tous les jours.
-- Le script peut être relancé sans risque.
-- =====================================================================

-- le document (de l'entraîneur p_owner) est-il partagé avec moi ?
create or replace function public.doc_ent_pour_moi(p_owner uuid, p_data jsonb)
returns boolean language sql stable security definer set search_path = public
as $$
  select auth.uid() is not null and p_owner <> auth.uid() and public.est_coach()
     and exists (select 1 from coach where uid = p_owner and actif)
     and (coalesce(p_data->'partageEnt'->>'mode', 'aucun') = 'tous'
       or (p_data->'partageEnt'->>'mode' = 'certains'
           and jsonb_typeof(p_data->'partageEnt'->'uids') = 'array'
           and p_data->'partageEnt'->'uids' ? auth.uid()::text))
$$;

-- les autres entraîneurs (pour choisir avec qui partager) : nom du carnet seulement
create or replace function public.entraineurs_annuaire()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not est_coach() then raise exception 'reserve a l''entraineur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('uid', c.uid,
      'nom', coalesce(nullif((select d.data->>'nom' from docs d where d.owner = c.uid and d.col = 'parametres' and d.id = 'general'), ''), nullif(c.nom, ''), 'Entraîneur'))
      order by c.cree_le)
    from coach c where c.actif and c.uid <> auth.uid()), '[]'::jsonb);
end $$;

-- les documents que les autres entraîneurs partagent avec moi
create or replace function public.docs_entraineurs_recus()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not est_coach() then raise exception 'reserve a l''entraineur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'owner', d.owner, 'id', d.id,
      'de', coalesce(nullif((select p.data->>'nom' from docs p where p.owner = d.owner and p.col = 'parametres' and p.id = 'general'), ''), nullif(c.nom, ''), 'Entraîneur'),
      'titre', d.data->>'titre', 'description', d.data->>'description', 'nomFichier', d.data->>'nomFichier',
      'contentType', d.data->>'contentType', 'taille', d.data->'taille', 'assetId', d.data->>'assetId', 'video', d.data->>'video',
      'redistribuer', coalesce((d.data->'partageEnt'->>'redistribuer')::boolean, false),
      'majLe', (extract(epoch from d.updated_at) * 1000)::bigint)
      order by d.updated_at desc)
    from docs d join coach c on c.uid = d.owner
    where d.col = 'documents' and public.doc_ent_pour_moi(d.owner, d.data)), '[]'::jsonb);
end $$;

-- fichier (PDF, image, vidéo) d'un document partagé avec moi : lecture permise
create or replace function public.ent_peut_lire_fichier(p_name text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.docs d
    where d.col = 'documents' and d.owner::text = split_part(p_name, '/', 1)
      and d.data->>'assetId' = split_part(p_name, '/', 2)
      and public.doc_ent_pour_moi(d.owner, d.data))
$$;
drop policy if exists "fichiers partages entre entraineurs" on storage.objects;
create policy "fichiers partages entre entraineurs" on storage.objects for select to authenticated
  using (bucket_id = 'fichiers' and public.ent_peut_lire_fichier(name));

revoke all on function public.doc_ent_pour_moi(uuid, jsonb), public.entraineurs_annuaire(), public.docs_entraineurs_recus(),
  public.ent_peut_lire_fichier(text) from public, anon;
grant execute on function public.doc_ent_pour_moi(uuid, jsonb), public.entraineurs_annuaire(), public.docs_entraineurs_recus(),
  public.ent_peut_lire_fichier(text) to authenticated;
