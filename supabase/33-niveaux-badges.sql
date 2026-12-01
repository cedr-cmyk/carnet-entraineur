-- V.1.10.78 : trois niveaux de badges qui s'empilent.
--  🥉 Bronze = Testeur · 🥈 Argent = Contributeur (participe aux frais ou aide activement) · 🥇 Or = Archer partenaire
--  • Le contributeur a tout ce qu'a le testeur (retours, lien Tir Parcours, options de test que l'entraîneur lui ouvre).
--  • En plus : thèmes et avatars exclusifs, bilan de saison (comme le partenaire).
--  • Restent réservés au partenaire : fil des partenaires, carte de partenaire, stage personnalisé, avant-première.
--  • Avatars : 4 dessins argentés pour les contributeurs (et les partenaires) ; les 4 dessins dorés restent aux partenaires.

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

-- Avatar choisi par l'archer : dessins dorés = partenaires seulement ; dessins argentés = contributeurs et partenaires
create or replace function public.archer_avatar(p_owner uuid, p_archer text, p_avatar jsonb) returns void language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if p_avatar is null or jsonb_typeof(p_avatar) = 'null' then v := 'null'::jsonb;
  else
    if coalesce(p_avatar->>'id', '') !~ '^[a-z]{2,20}$' or coalesce(p_avatar->>'fond', '') !~ '^#[0-9A-Fa-f]{6}$' then raise exception 'avatar invalide'; end if;
    if p_avatar->>'id' in ('couronne', 'medaille', 'trophee', 'blason')
       and not (public.archer_avantage(p_owner, p_archer, array['partenaire'], 'perso') and public.archer_a_badge(p_owner, p_archer, array['partenaire'])) then
      raise exception 'avatar reserve aux partenaires'; end if;
    if p_avatar->>'id' in ('argmedaille', 'argbouclier', 'argetoile', 'argfleches') and not public.archer_avantage(p_owner, p_archer, array['partenaire'], 'perso') then
      raise exception 'avatar reserve aux contributeurs'; end if;
    v := jsonb_build_object('id', p_avatar->>'id', 'fond', p_avatar->>'fond');
  end if;
  update docs set data = data || jsonb_build_object('avatar', v), updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer;
end $$;

-- fonctions internes : fermées à tous les comptes, comme avant (script 28)
revoke all on function public.archer_a_badge(uuid, text, text[]) from public, anon, authenticated;
revoke all on function public.archer_avantage(uuid, text, text[], text) from public, anon, authenticated;
