-- =====================================================================
-- 36-espaces-entraineurs.sql  ·  Carnet d'entraînement V.1.10.81 (essai)
-- Espaces entraîneurs : chaque entraîneur a son propre carnet, isolé des
-- autres ; l'administrateur (Dumoulin Consulting) les crée par code
-- d'invitation et voit un résumé de chaque espace (pas les données des archers).
-- Compatible avec le carnet de tous les jours (même base).
-- Le script peut être relancé sans risque.
-- =====================================================================

-- 1. Table des entraîneurs : nom, adresse, actif, administrateur
alter table public.coach add column if not exists admin   boolean     not null default false;
alter table public.coach add column if not exists actif   boolean     not null default true;
alter table public.coach add column if not exists nom     text        not null default '';
alter table public.coach add column if not exists cree_le timestamptz not null default now();

-- l'entraîneur déjà en place devient l'administrateur (seulement s'il n'y en a pas encore)
update public.coach set admin = true
 where not exists (select 1 from public.coach where admin);

-- 2. Qui est entraîneur, qui est administrateur
create or replace function public.est_coach()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from coach where uid = auth.uid() and actif) $$;

create or replace function public.est_admin()
returns boolean language sql stable security definer set search_path = public
as $$ select exists (select 1 from coach where uid = auth.uid() and actif and admin) $$;

create or replace function public.mon_role()
returns jsonb language sql stable security definer set search_path = public
as $$ select jsonb_build_object('coach', public.est_coach(), 'admin', public.est_admin()) $$;

-- 3. La maintenance concerne toute l'appli : réservée à l'administrateur
create or replace function public.basculer_maintenance(p_actif boolean)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  insert into maintenance (id, actif, depuis, maj) values (1, p_actif, case when p_actif then now() end, now())
    on conflict (id) do update set actif = excluded.actif, depuis = excluded.depuis, maj = now();
  return etat_maintenance();
end $$;

-- 4. Comptes récents : un entraîneur ne voit que les comptes reliés à son carnet
--    (archers, encadrants, codes utilisés) ; l'administrateur voit tout, comme avant
create or replace function public.comptes_recents()
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $$
declare adm boolean := public.est_admin();
begin
  if not public.est_coach() then raise exception 'reserve a l''entraineur'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', u.id,
      'email', u.email,
      'creeLe', (extract(epoch from u.created_at) * 1000)::bigint,
      'confirme', u.email_confirmed_at is not null,
      'derniere', case when u.last_sign_in_at is null then null else (extract(epoch from u.last_sign_in_at) * 1000)::bigint end,
      'archers', coalesce((select jsonb_agg(a.archer_id) from acces a where a.user_id = u.id and a.owner = auth.uid()), '[]'::jsonb),
      'encadrant', exists (select 1 from encadrants e where e.uid = u.id and e.owner = auth.uid()))
    order by u.created_at desc)
    from (select * from auth.users x
           where x.id <> auth.uid()
             and (adm
               or exists (select 1 from acces a where a.user_id = x.id and a.owner = auth.uid())
               or exists (select 1 from encadrants e where e.uid = x.id and e.owner = auth.uid())
               or exists (select 1 from invitations i where i.used_by = x.id and i.owner = auth.uid()))
           order by created_at desc limit 300) u), '[]'::jsonb);
end $$;

-- 5. Codes d'invitation des entraîneurs (créés par l'administrateur)
create table if not exists public.invitations_entraineurs (
  code       text primary key,
  nom        text not null default '',
  email      text not null default '',
  cree_par   uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  used_by    uuid references auth.users (id) on delete set null,
  used_at    timestamptz
);
alter table public.invitations_entraineurs enable row level security;
-- aucune règle d'accès direct : tout passe par les fonctions ci-dessous

create or replace function public.admin_inviter_entraineur(p_nom text, p_email text)
returns text language plpgsql security definer set search_path = public
as $$
declare c text;
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if coalesce(trim(p_nom), '') = '' then raise exception 'nom obligatoire'; end if;
  c := 'E' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 7));
  insert into invitations_entraineurs (code, nom, email, cree_par)
    values (c, left(trim(p_nom), 80), lower(left(trim(coalesce(p_email, '')), 120)), auth.uid());
  return c;
end $$;

create or replace function public.admin_annuler_invitation_entraineur(p_code text)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  delete from invitations_entraineurs where code = upper(trim(p_code)) and used_by is null;
end $$;

-- l'entraîneur invité tape son code (depuis l'écran « code d'invitation »)
-- renvoie false si ce n'est pas un code entraîneur (le carnet essaie alors le code archer)
create or replace function public.utiliser_code_entraineur(p_code text)
returns boolean language plpgsql security definer set search_path = public
as $$
declare i invitations_entraineurs;
begin
  if auth.uid() is null then raise exception 'non connecte'; end if;
  select * into i from invitations_entraineurs where code = upper(trim(p_code)) and used_by is null;
  if not found then return false; end if;
  insert into coach (uid, nom, actif) values (auth.uid(), i.nom, true)
    on conflict (uid) do update set actif = true, nom = case when coach.nom = '' then excluded.nom else coach.nom end;
  update invitations_entraineurs set used_by = auth.uid(), used_at = now() where code = i.code;
  return true;
end $$;

-- 6. Vue d'ensemble pour l'administrateur : un résumé par espace, sans les données des archers
create or replace function public.admin_entraineurs()
returns jsonb language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return jsonb_build_object(
    'entraineurs', coalesce((select jsonb_agg(jsonb_build_object(
        'uid', c.uid, 'nom', c.nom, 'admin', c.admin, 'actif', c.actif, 'moi', c.uid = auth.uid(),
        'email', u.email,
        'creeLe', (extract(epoch from c.cree_le) * 1000)::bigint,
        'derniere', case when u.last_sign_in_at is null then null else (extract(epoch from u.last_sign_in_at) * 1000)::bigint end,
        'carnet', coalesce((select d.data->>'nom' from docs d where d.owner = c.uid and d.col = 'parametres' and d.id = 'general'), ''),
        'clubs', coalesce((select jsonb_agg(d.data->>'nom' order by d.data->>'nom') from docs d where d.owner = c.uid and d.col = 'clubs'), '[]'::jsonb),
        'archers', (select count(*) from docs d where d.owner = c.uid and d.col = 'archers'),
        'comptesArchers', (select count(distinct a.user_id) from acces a where a.owner = c.uid),
        'encadrants', (select count(*) from encadrants e where e.owner = c.uid and e.actif),
        'activite', (select (extract(epoch from max(d.updated_at)) * 1000)::bigint from docs d where d.owner = c.uid))
      order by c.admin desc, c.cree_le)
      from coach c left join auth.users u on u.id = c.uid), '[]'::jsonb),
    'invitations', coalesce((select jsonb_agg(jsonb_build_object('code', i.code, 'nom', i.nom, 'email', i.email,
        'creeLe', (extract(epoch from i.created_at) * 1000)::bigint) order by i.created_at desc)
      from invitations_entraineurs i where i.used_by is null), '[]'::jsonb));
end $$;

-- suspendre / réactiver un espace (ses données sont gardées ; l'administrateur ne peut pas se suspendre)
create or replace function public.admin_entraineur_actif(p_uid uuid, p_actif boolean)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if p_uid = auth.uid() then raise exception 'impossible sur ton propre compte'; end if;
  update coach set actif = p_actif where uid = p_uid and not admin;
end $$;

-- 7. Droits d'exécution : comptes connectés seulement
revoke all on function public.est_admin(), public.mon_role(), public.admin_entraineurs(),
  public.admin_inviter_entraineur(text, text), public.admin_annuler_invitation_entraineur(text),
  public.admin_entraineur_actif(uuid, boolean), public.utiliser_code_entraineur(text) from public, anon;
grant execute on function public.est_admin(), public.mon_role(), public.admin_entraineurs(),
  public.admin_inviter_entraineur(text, text), public.admin_annuler_invitation_entraineur(text),
  public.admin_entraineur_actif(uuid, boolean), public.utiliser_code_entraineur(text) to authenticated;
