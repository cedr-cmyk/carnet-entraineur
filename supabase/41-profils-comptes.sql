-- =====================================================================
-- 41-profils-comptes.sql  ·  Carnet d'entraînement V.1.10.88 (essai)
-- Appli ADMIN › Comptes : chaque compte est montré par le nom de la personne
-- (sa fiche archer, ou son nom d'encadrant ou d'entraîneur), avec un profil :
-- date de création, clubs, entraîneur, codes d'invitation (en créer un nouveau,
-- supprimer un code pas encore utilisé). L'adresse mail se voit dans le profil.
-- À lancer après le script 40. Compatible avec le carnet de tous les jours.
-- Peut être relancé sans risque.
-- =====================================================================

create table if not exists public.admin_journal (
  id     bigint generated always as identity primary key,
  admin  uuid not null references auth.users (id) on delete cascade,
  action text not null,
  cible  text not null default '',
  le     timestamptz not null default now()
);
alter table public.admin_journal enable row level security;

-- noms des clubs d'un carnet à partir d'une liste d'identifiants
create or replace function public.noms_clubs(p_owner uuid, p_ids jsonb)
returns jsonb language sql stable security definer set search_path = public
as $$ select coalesce((select jsonb_agg(c.data->>'nom' order by c.data->>'nom') from docs c
         where c.owner = p_owner and c.col = 'clubs' and jsonb_typeof(p_ids) = 'array' and p_ids ? c.id), '[]'::jsonb) $$;

-- fiche « personne » d'une fiche archer (nom, prénom, clubs)
create or replace function public.fiche_archer(p_owner uuid, p_archer text)
returns jsonb language sql stable security definer set search_path = public
as $$ select jsonb_build_object('owner', p_owner, 'archerId', p_archer, 'carnet', public.nom_carnet(p_owner), 'moi', p_owner = auth.uid(),
         'prenom', coalesce(a.data->>'prenom', ''), 'nom', coalesce(a.data->>'nom', ''),
         'clubs', public.noms_clubs(p_owner, a.data->'clubIds'),
         'codes', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'creeLe', (extract(epoch from i.created_at) * 1000)::bigint,
                    'utilise', i.used_by is not null, 'utiliseLe', case when i.used_at is null then null else (extract(epoch from i.used_at) * 1000)::bigint end,
                    'par', (select u.email from auth.users u where u.id = i.used_by)) order by i.created_at desc)
                  from invitations i where i.owner = p_owner and i.archer_id = p_archer), '[]'::jsonb))
       from (select (select data from docs where owner = p_owner and col = 'archers' and id = p_archer) as data) a $$;

create or replace function public.admin_comptes()
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return jsonb_build_object(
    'comptes', coalesce((select jsonb_agg(x.o order by x.cree desc) from (
      select u.created_at cree, jsonb_build_object(
        'id', u.id, 'email', u.email, 'moi', u.id = auth.uid(),
        'creeLe', (extract(epoch from u.created_at) * 1000)::bigint,
        'confirme', u.email_confirmed_at is not null,
        'derniere', case when u.last_sign_in_at is null then null else (extract(epoch from u.last_sign_in_at) * 1000)::bigint end,
        'entraineur', (select jsonb_build_object('nom', public.nom_carnet(c.uid), 'actif', c.actif, 'admin', c.admin,
                         'clubs', coalesce((select jsonb_agg(d.data->>'nom' order by d.data->>'nom') from docs d where d.owner = c.uid and d.col = 'clubs'), '[]'::jsonb))
                       from coach c where c.uid = u.id),
        'archer', coalesce((select jsonb_agg(public.fiche_archer(a.owner, a.archer_id)) from acces a where a.user_id = u.id), '[]'::jsonb),
        'encadrant', coalesce((select jsonb_agg(jsonb_build_object('carnet', public.nom_carnet(e.owner), 'nom', e.nom, 'actif', e.actif,
                         'clubs', public.noms_clubs(e.owner, e.droits->'clubs'))) from encadrants e where e.uid = u.id), '[]'::jsonb)) o
      from (select * from auth.users order by created_at desc limit 1000) u) x), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('action', j.action, 'cible', j.cible, 'le', (extract(epoch from j.le) * 1000)::bigint) order by j.id desc)
      from (select * from admin_journal order by id desc limit 30) j), '[]'::jsonb));
end $$;

-- nouveau code d'invitation pour une fiche archer (de n'importe quel carnet actif)
create or replace function public.admin_code_creer(p_owner uuid, p_archer text)
returns text language plpgsql security definer set search_path = public
as $$
declare c text; n text;
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if not exists (select 1 from coach where uid = p_owner and actif) then raise exception 'carnet inconnu ou suspendu'; end if;
  select trim(coalesce(data->>'prenom', '') || ' ' || coalesce(data->>'nom', '')) into n from docs where owner = p_owner and col = 'archers' and id = p_archer;
  if n is null then raise exception 'fiche archer introuvable'; end if;
  c := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
  insert into invitations (code, owner, archer_id) values (c, p_owner, p_archer);
  insert into admin_journal (admin, action, cible) values (auth.uid(), 'code créé ' || c, n || ' (' || public.nom_carnet(p_owner) || ')');
  return c;
end $$;

-- supprimer un code pas encore utilisé
create or replace function public.admin_code_supprimer(p_code text)
returns void language plpgsql security definer set search_path = public
as $$
declare i invitations; n text;
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  select * into i from invitations where code = upper(trim(p_code));
  if not found then raise exception 'code introuvable'; end if;
  if i.used_by is not null then raise exception 'code deja utilise'; end if;
  select trim(coalesce(data->>'prenom', '') || ' ' || coalesce(data->>'nom', '')) into n from docs where owner = i.owner and col = 'archers' and id = i.archer_id;
  delete from invitations where code = i.code;
  insert into admin_journal (admin, action, cible) values (auth.uid(), 'code supprimé ' || i.code, coalesce(n, i.archer_id) || ' (' || public.nom_carnet(i.owner) || ')');
end $$;

-- les fonctions intermédiaires ne s'appellent pas directement (elles servent seulement aux fonctions admin ci-dessus)
revoke all on function public.noms_clubs(uuid, jsonb), public.fiche_archer(uuid, text), public.nom_carnet(uuid) from public, anon, authenticated;
revoke all on function public.admin_comptes(), public.admin_code_creer(uuid, text), public.admin_code_supprimer(text) from public, anon;
grant execute on function public.admin_comptes(), public.admin_code_creer(uuid, text), public.admin_code_supprimer(text) to authenticated;
