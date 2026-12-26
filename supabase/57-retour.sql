-- Retour en arrière du script 57 : À NE LANCER QU'EN CAS DE PROBLÈME.
-- Remet le club et tout ce qui avait été déplacé dans l'ancien carnet, avec l'ancien nom du club.
-- Les changements faits depuis sur ces éléments sont gardés ; ce qui a été créé depuis (nouvelles séances, nouveaux tirs) reste chez Dumoulin Archery.
begin;
do $$
declare ancien constant uuid := 'b230ad12-4f48-4465-ace4-e481d9597a03'; nouveau uuid := public.admin_uid();
begin
  update docs d set owner = ancien, updated_at = now() from sauvegarde_57 s
    where s.quoi = 'docs' and d.owner = nouveau and d.col = s.contenu->>'col' and d.id = s.contenu->>'id';
  update docs d set data = jsonb_set(d.data, '{nom}', s.contenu->'data'->'nom') from sauvegarde_57 s
    where s.quoi = 'docs' and s.contenu->>'col' = 'clubs' and d.owner = ancien and d.col = 'clubs' and d.id = s.contenu->>'id';
  update acces a set owner = ancien from (select distinct contenu->>'id' id from sauvegarde_57 where quoi = 'docs' and contenu->>'col' = 'archers') s where a.owner = nouveau and a.archer_id = s.id;
  update invitations i set owner = ancien from (select distinct contenu->>'id' id from sauvegarde_57 where quoi = 'docs' and contenu->>'col' = 'archers') s where i.owner = nouveau and i.archer_id = s.id;
  update scores_proposes p set owner = ancien from (select distinct contenu->>'id' id from sauvegarde_57 where quoi = 'docs' and contenu->>'col' = 'archers') s where p.owner = nouveau and p.archer_id = s.id;
  update encadrants e set owner = ancien from sauvegarde_57 s where s.quoi = 'encadrants' and e.owner = nouveau and e.email = s.contenu->>'email';
  -- partages des documents : comme avant
  update docs d set data = (d.data - 'partageClubs' - 'partageArchers')
      || jsonb_strip_nulls(jsonb_build_object('partageClubs', s.contenu->'data'->'partageClubs', 'partageArchers', s.contenu->'data'->'partageArchers')), updated_at = now()
    from sauvegarde_57 s where s.quoi = 'partages' and d.owner = nouveau and d.col = 'documents' and d.id = s.contenu->>'id';
  delete from sauvegarde_57;
end $$;
commit;
