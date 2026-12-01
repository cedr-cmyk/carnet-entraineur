-- V.1.10.78 : trois niveaux de badges qui s'empilent.
--  🥉 Bronze = Testeur · 🥈 Argent = Contributeur (participe aux frais ou aide activement) · 🥇 Or = Archer partenaire
--  • Le contributeur a tout ce qu'a le testeur (retours, lien Tir Parcours, options de test que l'entraîneur lui ouvre).
--  • En plus : thèmes et avatars exclusifs, bilan de saison (comme le partenaire).
--  • Restent réservés au partenaire : fil des partenaires, carte de partenaire, stage personnalisé, avant-première.
--  • Avatars : 4 dessins bronze pour tous les badges, 4 argentés pour contributeurs et partenaires, 4 dorés pour les partenaires.
--  • Le dessin choisi est enregistré avec l'avatar (svg), pour qu'un dessin créé dans une version d'essai s'affiche partout.
--  • Badge personnel : le partenaire propose une image, elle ne s'affiche qu'après validation par l'entraîneur.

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
    if p_avatar->>'id' like 'brz%' and not public.archer_a_badge(p_owner, p_archer, array['testeur']) then
      raise exception 'avatar reserve aux badges'; end if;
    if p_avatar->>'id' = 'img' and not exists (select 1 from docs where owner = p_owner and col = 'archers' and id = p_archer
        and data->'espace'->'badges'->>'partenaire' = 'true' and coalesce(data->'espace'->>'badgeImg', '') like 'data:image/%') then
      raise exception 'badge pas encore valide'; end if;
    v := jsonb_build_object('id', p_avatar->>'id', 'fond', p_avatar->>'fond');
    -- le dessin lui-même (formes simples seulement) : affiché par les versions qui ne le connaissent pas encore
    if jsonb_typeof(p_avatar->'svg') = 'string' and length(p_avatar->>'svg') <= 6000
       and p_avatar->>'svg' !~* '(script|foreignobject|href|url\(|javascript|on[a-z]+\s*=|style|<!|&)' then
      v := v || jsonb_build_object('svg', p_avatar->>'svg');
    end if;
  end if;
  update docs set data = data || jsonb_build_object('avatar', v), updated_at = now() where owner = p_owner and col = 'archers' and id = p_archer;
end $$;

-- Badge personnel proposé par un partenaire : rangé « en attente » (collection badgesPerso), l'entraîneur le valide ou le refuse
create or replace function public.archer_badge_perso(p_owner uuid, p_archer text, p_img text) returns text language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if not (public.archer_avantage(p_owner, p_archer, array['partenaire'], 'perso') and public.archer_a_badge(p_owner, p_archer, array['partenaire'])) then
    raise exception 'reserve aux partenaires'; end if;
  if p_img is null or length(p_img) > 90000 or p_img !~ '^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$' then raise exception 'image invalide'; end if;
  -- une seule proposition en attente par archer : la nouvelle remplace l'ancienne
  insert into docs(owner, col, id, data, updated_at) values (p_owner, 'badgesPerso', p_archer,
    jsonb_build_object('archerId', p_archer, 'img', p_img, 'statut', 'attente', 'createdAt', (extract(epoch from now()) * 1000)::bigint), now())
  on conflict (owner, col, id) do update set data = excluded.data, updated_at = now();
  return p_archer;
end $$;
revoke all on function public.archer_badge_perso(uuid, text, text) from public, anon;
grant execute on function public.archer_badge_perso(uuid, text, text) to authenticated;

-- fonctions internes : fermées à tous les comptes, comme avant (script 28)
revoke all on function public.archer_a_badge(uuid, text, text[]) from public, anon, authenticated;
revoke all on function public.archer_avantage(uuid, text, text[], text) from public, anon, authenticated;
