-- =====================================================================
-- 40-gestion-comptes.sql  ·  Carnet d'entraînement V.1.10.87 (essai)
-- Appli ADMIN › Comptes : la liste de tous les comptes avec leur rôle
-- (entraîneur, archer, encadrant, pas relié), et deux actions :
--   - confirmer l'adresse d'un compte bloqué (mail de confirmation pas reçu) ;
--   - supprimer un compte (jamais le tien, jamais un compte entraîneur :
--     son carnet partirait avec ; pour un entraîneur, suspends son espace).
-- Chaque action est notée dans un journal. Réservé à l'administrateur.
-- Compatible avec le carnet de tous les jours. Peut être relancé sans risque.
-- =====================================================================

create table if not exists public.admin_journal (
  id     bigint generated always as identity primary key,
  admin  uuid not null references auth.users (id) on delete cascade,
  action text not null,
  cible  text not null default '',
  le     timestamptz not null default now()
);
alter table public.admin_journal enable row level security;
-- aucune règle d'accès direct : tout passe par les fonctions ci-dessous

-- nom affiché d'un carnet (nom de l'entraîneur dans ses paramètres)
create or replace function public.nom_carnet(p_owner uuid)
returns text language sql stable security definer set search_path = public
as $$ select coalesce(nullif((select data->>'nom' from docs where owner = p_owner and col = 'parametres' and id = 'general'), ''),
                      nullif((select nom from coach where uid = p_owner), ''), 'Entraîneur') $$;

create or replace function public.admin_comptes()
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return jsonb_build_object(
    'comptes', coalesce((select jsonb_agg(jsonb_build_object(
      'id', u.id, 'email', u.email, 'moi', u.id = auth.uid(),
      'creeLe', (extract(epoch from u.created_at) * 1000)::bigint,
      'confirme', u.email_confirmed_at is not null,
      'derniere', case when u.last_sign_in_at is null then null else (extract(epoch from u.last_sign_in_at) * 1000)::bigint end,
      'entraineur', (select jsonb_build_object('nom', public.nom_carnet(c.uid), 'actif', c.actif, 'admin', c.admin) from coach c where c.uid = u.id),
      'archer', coalesce((select jsonb_agg(jsonb_build_object('carnet', public.nom_carnet(x.owner), 'fiches', x.n, 'moi', x.owner = auth.uid()))
                          from (select owner, count(*) n from acces where user_id = u.id group by owner) x), '[]'::jsonb),
      'encadrant', coalesce((select jsonb_agg(jsonb_build_object('carnet', public.nom_carnet(e.owner), 'actif', e.actif))
                          from encadrants e where e.uid = u.id), '[]'::jsonb))
      order by u.created_at desc)
      from (select * from auth.users order by created_at desc limit 1000) u), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('action', j.action, 'cible', j.cible, 'le', (extract(epoch from j.le) * 1000)::bigint) order by j.id desc)
      from (select * from admin_journal order by id desc limit 30) j), '[]'::jsonb));
end $$;

create or replace function public.admin_compte_confirmer(p_uid uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare e text;
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  update auth.users set email_confirmed_at = now() where id = p_uid and email_confirmed_at is null returning email into e;
  if e is not null then insert into admin_journal (admin, action, cible) values (auth.uid(), 'adresse confirmée', e); end if;
end $$;

create or replace function public.admin_compte_supprimer(p_uid uuid)
returns void language plpgsql security definer set search_path = public, auth
as $$
declare e text;
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if p_uid = auth.uid() then raise exception 'impossible de supprimer ton propre compte'; end if;
  if exists (select 1 from coach where uid = p_uid) then raise exception 'compte entraineur : suspends son espace (son carnet partirait avec)'; end if;
  select email into e from auth.users where id = p_uid;
  if e is null then raise exception 'compte introuvable'; end if;
  delete from auth.users where id = p_uid; -- ses accès (archer, parcours) partent avec ; les fiches des archers restent dans les carnets
  insert into admin_journal (admin, action, cible) values (auth.uid(), 'compte supprimé', e);
end $$;

revoke all on function public.nom_carnet(uuid), public.admin_comptes(), public.admin_compte_confirmer(uuid), public.admin_compte_supprimer(uuid) from public, anon;
grant execute on function public.nom_carnet(uuid), public.admin_comptes(), public.admin_compte_confirmer(uuid), public.admin_compte_supprimer(uuid) to authenticated;
