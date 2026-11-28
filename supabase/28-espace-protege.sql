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
