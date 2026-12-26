-- 57 : le club « Dumoulin Consulting » passe dans le carnet de Dumoulin Archery et prend son nom.
--  • Fiches, séances, présences, carnets de tir, exercices attribués, concours et évaluation suivent ; les autres clubs ne bougent pas.
--  • Les accès (espace archer, codes, entraîneurs du club) suivent aussi : personne n'a de code à retaper.
--  • Un entraîneur de club ne peut ouvrir, dans le carnet de Dumoulin Archery, que les fichiers des éléments qu'il a le droit de voir.
--  • Les documents que ces archers voyaient restent partagés avec eux (dans la copie du carnet de Dumoulin Archery).
--  • Une copie de tout ce qui bouge est gardée dans la table sauvegarde_57 (fermée à l'appli). Retour en arrière : 57-retour.sql.
--  Peut être relancé sans risque : s'il a déjà été fait, il ne déplace plus rien.

begin;

create or replace function public.enc_peut_lire_fichier(p_name text)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (select 1 from public.encadrants e where e.uid = auth.uid() and e.actif and e.owner::text = split_part(p_name, '/', 1)
           -- script 57 : dossier de Dumoulin Archery (documents privés de l'ADMIN) : seulement les fichiers d'un élément visible
           and (e.owner is distinct from public.admin_uid()
             or (length(split_part(p_name, '/', 2)) > 5 and exists (select 1 from public.docs d where d.owner = e.owner
                   and d.col in ('documents', 'parametres', 'clubs', 'archers', 'seances', 'concours', 'evaluations', 'carnetEntrees', 'materiel', 'attributions', 'fiches')
                   and strpos(d.data::text, split_part(p_name, '/', 2)) > 0
                   and public.enc_peut(d.owner, d.col, d.id, d.data, false)))))
      or (public.est_admin() and exists (select 1 from public.support_acces s where s.owner::text = split_part(p_name, '/', 1)
            and s.admin = auth.uid() and s.statut = 'accorde' and s.expire_le > now()))
$function$;
revoke execute on function public.enc_peut_lire_fichier(text) from public, anon;
grant execute on function public.enc_peut_lire_fichier(text) to authenticated;

create table if not exists public.sauvegarde_57 (quoi text not null, contenu jsonb not null, le timestamptz not null default now());
alter table public.sauvegarde_57 enable row level security;
revoke all on public.sauvegarde_57 from public, anon, authenticated;

do $$
declare
  ancien constant uuid := 'b230ad12-4f48-4465-ace4-e481d9597a03';
  club constant text := 'gbjmtp5ujl';
  nouveau uuid := public.admin_uid();
  fiches text[]; n int;
begin
  if nouveau is null or nouveau = ancien then raise exception 'compte Dumoulin Archery introuvable : rien n''a été déplacé'; end if;
  perform 1 from docs where owner = ancien and col = 'clubs' and id = club for update;
  if not found then raise notice 'Déjà fait : le club n''est plus dans l''ancien carnet.'; return; end if;
  select coalesce(array_agg(id), '{}') into fiches from docs where owner = ancien and col = 'archers' and data->'clubIds' ? club;

  -- rien ne doit être partagé avec un autre club
  if exists (select 1 from docs where owner = ancien and col = 'archers' and id = any (fiches) and jsonb_array_length(data->'clubIds') <> 1) then
    raise exception 'une fiche est aussi dans un autre club : rien n''a été déplacé'; end if;
  if exists (select 1 from encadrants where owner = ancien and droits->'clubs' ? club and jsonb_array_length(droits->'clubs') <> 1) then
    raise exception 'un encadrant a aussi un autre club : rien n''a été déplacé'; end if;

  create temporary table a_bouger on commit drop as
    select d.col, d.id from docs d where d.owner = ancien and (
      (d.col = 'clubs' and d.id = club)
      or (d.col in ('archers', 'pointsTirArcher', 'docsLus') and d.id = any (fiches))
      or (d.col <> 'documents' and (d.data->>'clubId' = club or d.data->>'archerId' = any (fiches)))
      or (d.col = 'reponses' and exists (select 1 from docs s where s.owner = ancien and s.col = 'seances' and s.id = d.data->>'seanceId' and s.data->>'clubId' = club))
      or (d.col = 'concours' and jsonb_typeof(d.data->'resultats') = 'object' and d.data->'resultats' ?| fiches));
  if exists (select 1 from a_bouger b join docs d on d.owner = ancien and d.col = b.col and d.id = b.id,
               jsonb_object_keys(d.data->'resultats') k where b.col = 'concours' and not (k = any (fiches))) then
    raise exception 'un concours a aussi un archer d''un autre club : rien n''a été déplacé'; end if;
  if exists (select 1 from a_bouger b join docs d on d.owner = nouveau and d.col = b.col and d.id = b.id) then
    raise exception 'un élément existe déjà dans le carnet de Dumoulin Archery : rien n''a été déplacé'; end if;

  if exists (select 1 from a_bouger b join docs d on d.owner = ancien and d.col = b.col and d.id = b.id where d.data::text ~ '"assetId": *"[^"]') then
    raise exception 'un élément a un fichier joint, à copier d''abord : rien n''a été déplacé'; end if;
  if exists (select 1 from docs d where d.owner = nouveau and exists (select 1 from unnest(fiches) f where strpos(d.data::text, '"' || f || '"') > 0)) then
    raise exception 'un retour ou une prestation cite déjà une de ces fiches : rien n''a été déplacé'; end if;

  -- documents vus par ces archers : tout le club, un archer choisi, ou un badge
  create temporary table a_partager on commit drop as
    select d.id, coalesce(d.data->'partageClubs' ?| array['*', club], false) as au_club,
      array(select a.id from docs a where a.owner = ancien and a.col = 'archers' and a.id = any (fiches)
        and (coalesce(d.data->'partageArchers' ? a.id, false)
          or exists (select 1 from jsonb_each(case when jsonb_typeof(a.data->'espace'->'badges') = 'object' then a.data->'espace'->'badges' else '{}'::jsonb end) b(k, v)
                     where b.v = 'true'::jsonb and coalesce(d.data->'partageBadges' ? b.k, false))) order by a.id) as aux_archers
    from docs d where d.owner = ancien and d.col = 'documents';
  delete from a_partager where not au_club and cardinality(aux_archers) = 0;
  if exists (select 1 from a_partager p where not exists (select 1 from docs d where d.owner = nouveau and d.col = 'documents' and d.id = p.id)) then
    raise exception 'un document partagé manque dans le carnet de Dumoulin Archery : rien n''a été déplacé'; end if;
  insert into sauvegarde_57 (quoi, contenu) select 'partages', to_jsonb(d) from docs d join a_partager p on d.owner = nouveau and d.col = 'documents' and d.id = p.id;

  insert into sauvegarde_57 (quoi, contenu) select 'docs', to_jsonb(d) from docs d join a_bouger b on d.owner = ancien and d.col = b.col and d.id = b.id;
  insert into sauvegarde_57 (quoi, contenu) select 'acces', to_jsonb(a) from acces a where a.owner = ancien and a.archer_id = any (fiches);
  insert into sauvegarde_57 (quoi, contenu) select 'invitations', to_jsonb(i) from invitations i where i.owner = ancien and i.archer_id = any (fiches);
  insert into sauvegarde_57 (quoi, contenu) select 'scores_proposes', to_jsonb(s) from scores_proposes s where s.owner = ancien and s.archer_id = any (fiches);
  insert into sauvegarde_57 (quoi, contenu) select 'encadrants', to_jsonb(e) from encadrants e where e.owner = ancien and e.droits->'clubs' ? club;

  update docs d set owner = nouveau, updated_at = now() from a_bouger b where d.owner = ancien and d.col = b.col and d.id = b.id;
  get diagnostics n = row_count;
  update docs set data = jsonb_set(data, '{nom}', '"Dumoulin Archery"') where owner = nouveau and col = 'clubs' and id = club;
  update docs d set data = d.data
      || case when p.au_club then jsonb_build_object('partageClubs', (case when jsonb_typeof(d.data->'partageClubs') = 'array' then (d.data->'partageClubs') - club else '[]'::jsonb end) || to_jsonb(club)) else '{}'::jsonb end
      || case when cardinality(p.aux_archers) > 0 then jsonb_build_object('partageArchers', (case when jsonb_typeof(d.data->'partageArchers') = 'array' then (d.data->'partageArchers') - p.aux_archers else '[]'::jsonb end) || to_jsonb(p.aux_archers)) else '{}'::jsonb end,
      updated_at = now()
    from a_partager p where d.owner = nouveau and d.col = 'documents' and d.id = p.id;
  update acces set owner = nouveau where owner = ancien and archer_id = any (fiches);
  update invitations set owner = nouveau where owner = ancien and archer_id = any (fiches);
  update scores_proposes set owner = nouveau where owner = ancien and archer_id = any (fiches);
  update encadrants set owner = nouveau where owner = ancien and droits->'clubs' ? club;
  -- plus rien du club ne doit rester derrière
  if exists (select 1 from docs d where d.owner = ancien and d.col not in ('parametres', 'documents')
      and (strpos(d.data::text, '"' || club || '"') > 0 or exists (select 1 from unnest(fiches) f where strpos(d.data::text, '"' || f || '"') > 0))) then
    raise exception 'un élément du club resterait dans l''ancien carnet : rien n''a été déplacé'; end if;
  raise notice '% éléments déplacés, dont % fiches.', n, cardinality(fiches);
end $$;

commit;

-- Contrôle : le club, son nouveau carnet et son nombre de fiches
select d.data->>'nom' as club, public.nom_carnet(d.owner) as carnet,
  (select count(*) from public.docs a where a.owner = d.owner and a.col = 'archers' and a.data->'clubIds' ? d.id) as fiches
from public.docs d where d.col = 'clubs' order by 2, 1;
