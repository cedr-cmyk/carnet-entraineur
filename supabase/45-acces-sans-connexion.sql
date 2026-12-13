-- V.1.10.101 (script 45) : ménage des accès sans connexion
-- À lancer une fois dans Supabase › SQL Editor. Ne change rien pour les entraîneurs ni pour les archers connectés.
--
-- 1. Les fonctions qui ne servent qu'aux personnes connectées ne sont plus appelables sans connexion.
--    Elles vérifiaient déjà qui appelle : rien ne fuyait, c'est du rangement.
--    Restent ouvertes sans connexion, car les pages publiques en ont besoin :
--    anim_public, anim_public_cible, anim_public_essai, anim_public_inscrire (page des animations, anim.html)
--    inscription_club, inscription_envoyer (formulaire d'inscription, inscription.html)
revoke execute on function public.admin_saison_ouvrir(text) from public, anon;
revoke execute on function public.admin_saison_fermer(text) from public, anon;
revoke execute on function public.saisons_liste() from public, anon;
revoke execute on function public.archer_peut_lire(text) from public, anon;
revoke execute on function public.doc_partage_archer(jsonb, jsonb, text) from public, anon;
revoke execute on function public.est_coach() from public, anon;
-- fonction de garde (déclencheur) : personne n'a à l'appeler directement ; le déclencheur, lui, continue de marcher
revoke execute on function public.garde_profil_fictif() from public, anon, authenticated;

grant execute on function public.admin_saison_ouvrir(text) to authenticated;
grant execute on function public.admin_saison_fermer(text) to authenticated;
grant execute on function public.saisons_liste() to authenticated;
grant execute on function public.archer_peut_lire(text) to authenticated;
grant execute on function public.doc_partage_archer(jsonb, jsonb, text) to authenticated;
grant execute on function public.est_coach() to authenticated;

-- 2. Les deux fonctions de calcul utilisées par les autres cherchent leurs tables seulement dans « public »
alter function public.seance_pour(jsonb, jsonb) set search_path = public;
alter function public.doc_partage(jsonb, jsonb) set search_path = public;

-- 3. Pour la suite : une nouvelle fonction n'est plus appelable sans connexion par défaut.
--    Une fonction destinée à une page publique devra le dire : grant execute on function ... to anon;
alter default privileges for role postgres in schema public revoke execute on functions from public, anon;
