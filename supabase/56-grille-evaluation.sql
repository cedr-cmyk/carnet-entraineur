-- 56 : grille d'évaluation personnalisée (V.1.10.160)
-- Une évaluation faite avec la grille personnalisée de l'entraîneur en garde une copie (data.grille).
-- L'archer la reçoit avec son évaluation partagée, pour voir les bons critères et les bons niveaux.
-- Rien d'autre ne change dans espace_archer (mêmes vérifications, mêmes droits). Peut être relancé sans risque.
do $$
declare
  def text := pg_get_functiondef('public.espace_archer(uuid,text)'::regprocedure);
  avant constant text := '''observation'', data->>''observation''';
begin
  if position('''grille'', data->''grille''' in def) > 0 then
    raise notice 'Déjà fait : rien à changer.';
    return;
  end if;
  if (length(def) - length(replace(def, avant, ''))) <> length(avant) then
    raise exception 'La fonction espace_archer a changé : script 56 à revoir.';
  end if;
  execute replace(def, avant, avant || ', ''grille'', data->''grille''');
end $$;
