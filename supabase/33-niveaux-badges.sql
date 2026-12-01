-- V.1.10.78 : trois niveaux de badges qui s'empilent.
--  🥉 Bronze = Testeur · 🥈 Argent = Contributeur (participe aux frais ou aide activement) · 🥇 Or = Archer partenaire
--  • Le contributeur a tout ce qu'a le testeur (retours, lien Tir Parcours, options de test que l'entraîneur lui ouvre).
--  • En plus : thèmes et avatars exclusifs, bilan de saison (comme le partenaire).
--  • Restent réservés au partenaire : fil des partenaires, carte de partenaire, stage personnalisé, avant-première.
-- Rien à changer dans les autres fonctions : elles passent toutes par ces deux fonctions d'aide.

create or replace function public.archer_a_badge(p_owner uuid, p_archer text, p_badges text[]) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from docs where owner = p_owner and col = 'archers' and id = p_archer
    and exists (select 1 from unnest(p_badges || case when 'testeur' = any(p_badges) then array['contributeur', 'partenaire'] else array[]::text[] end) b
                where data->'espace'->'badges'->>b = 'true'))
$$;

create or replace function public.archer_avantage(p_owner uuid, p_archer text, p_badges text[], p_av text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from docs where owner = p_owner and col = 'archers' and id = p_archer
    and exists (select 1 from unnest(p_badges
                  || case when 'testeur' = any(p_badges) then array['contributeur', 'partenaire'] else array[]::text[] end
                  || case when 'partenaire' = any(p_badges) and p_av in ('perso', 'bilan') then array['contributeur'] else array[]::text[] end) b
                where data->'espace'->'badges'->>b = 'true')
    and coalesce(data->'espace'->'avantages'->>p_av, '') <> 'false')
$$;

-- fonctions internes : fermées à tous les comptes, comme avant (script 28)
revoke all on function public.archer_a_badge(uuid, text, text[]) from public, anon, authenticated;
revoke all on function public.archer_avantage(uuid, text, text[], text) from public, anon, authenticated;
