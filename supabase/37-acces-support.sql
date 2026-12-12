-- =====================================================================
-- 37-acces-support.sql  ·  Carnet d'entraînement V.1.10.82 (essai)
-- Accès support : l'administrateur (Dumoulin Consulting) demande l'accès au
-- carnet d'un entraîneur pour régler un problème ; l'entraîneur accepte ou
-- refuse. L'accès est en lecture seule, limité dans le temps, coupable à tout
-- moment, et chaque ouverture est notée (l'entraîneur la voit).
-- À lancer après le script 36. Compatible avec le carnet de tous les jours.
-- Le script peut être relancé sans risque.
-- =====================================================================

create table if not exists public.support_acces (
  id         bigint generated always as identity primary key,
  owner      uuid not null references auth.users (id) on delete cascade,  -- l'entraîneur aidé
  admin      uuid not null references auth.users (id) on delete cascade,  -- qui demande
  message    text not null default '',
  statut     text not null default 'demande' check (statut in ('demande', 'accorde', 'refuse', 'termine')),
  demande_le timestamptz not null default now(),
  repondu_le timestamptz,
  expire_le  timestamptz,
  ferme_le   timestamptz
);
create index if not exists support_acces_owner on public.support_acces (owner, demande_le desc);

create table if not exists public.support_journal (
  id    bigint generated always as identity primary key,
  owner uuid not null references auth.users (id) on delete cascade,
  admin uuid not null references auth.users (id) on delete cascade,
  vu_le timestamptz not null default now()
);
alter table public.support_acces   enable row level security;
alter table public.support_journal enable row level security;
-- aucune règle d'accès direct : tout passe par les fonctions ci-dessous

-- l'accès en cours (accordé et pas expiré) pour un carnet
create or replace function public.support_actif(p_owner uuid)
returns boolean language sql stable security definer set search_path = public
as $$ select public.est_admin() and exists (select 1 from support_acces
         where owner = p_owner and admin = auth.uid() and statut = 'accorde' and expire_le > now()) $$;

-- ---------- côté administrateur ----------
create or replace function public.admin_support_demander(p_owner uuid, p_message text)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if p_owner = auth.uid() then raise exception 'c''est ton propre carnet'; end if;
  if not exists (select 1 from coach where uid = p_owner) then raise exception 'entraineur inconnu'; end if;
  -- une seule demande en attente à la fois : l'ancienne est remplacée
  update support_acces set statut = 'termine', ferme_le = now() where owner = p_owner and statut = 'demande';
  insert into support_acces (owner, admin, message) values (p_owner, auth.uid(), left(coalesce(trim(p_message), ''), 500));
  return public.admin_support_liste();
end $$;

create or replace function public.admin_support_liste()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return coalesce((select jsonb_object_agg(x.owner, jsonb_build_object('statut', case when x.statut = 'accorde' and x.expire_le <= now() then 'termine' else x.statut end,
      'demandeLe', (extract(epoch from x.demande_le) * 1000)::bigint,
      'expireLe', case when x.expire_le is null then null else (extract(epoch from x.expire_le) * 1000)::bigint end))
    from (select distinct on (owner) * from support_acces order by owner, id desc) x), '{}'::jsonb);
end $$;

-- ouvre le carnet en lecture seule : renvoie de quoi l'afficher, et note la consultation
create or replace function public.admin_support_ouvrir(p_owner uuid)
returns jsonb language plpgsql security definer set search_path = public
as $$
declare e timestamptz;
begin
  if not public.support_actif(p_owner) then raise exception 'acces support non accorde ou termine'; end if;
  select max(expire_le) into e from support_acces where owner = p_owner and statut = 'accorde';
  insert into support_journal (owner, admin) values (p_owner, auth.uid());
  return jsonb_build_object('owner', p_owner,
    'entraineur', coalesce((select data->>'nom' from docs where owner = p_owner and col = 'parametres' and id = 'general'), (select nom from coach where uid = p_owner), ''),
    'clubs', coalesce((select jsonb_agg(id) from docs where owner = p_owner and col = 'clubs'), '[]'::jsonb),
    'expireLe', (extract(epoch from e) * 1000)::bigint);
end $$;

-- ---------- côté entraîneur ----------
create or replace function public.support_ma_demande()
returns jsonb language plpgsql stable security definer set search_path = public
as $$
declare d support_acces;
begin
  if not est_coach() then return null; end if;
  select * into d from support_acces where owner = auth.uid() and statut in ('demande', 'accorde') order by id desc limit 1;
  return jsonb_build_object(
    'demande', case when not found or (d.statut = 'accorde' and d.expire_le <= now()) then null else jsonb_build_object(
      'id', d.id, 'statut', d.statut, 'message', d.message,
      'demandeLe', (extract(epoch from d.demande_le) * 1000)::bigint,
      'expireLe', case when d.expire_le is null then null else (extract(epoch from d.expire_le) * 1000)::bigint end) end,
    'consultations', coalesce((select jsonb_agg((extract(epoch from j.vu_le) * 1000)::bigint order by j.vu_le desc)
      from (select vu_le from support_journal where owner = auth.uid() order by vu_le desc limit 20) j), '[]'::jsonb));
end $$;

create or replace function public.support_repondre(p_id bigint, p_accord boolean, p_jours int)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not est_coach() then raise exception 'reserve a l''entraineur'; end if;
  update support_acces set statut = case when p_accord then 'accorde' else 'refuse' end, repondu_le = now(),
         expire_le = case when p_accord then now() + make_interval(days => greatest(1, least(coalesce(p_jours, 3), 14))) end
   where id = p_id and owner = auth.uid() and statut = 'demande';
  return public.support_ma_demande();
end $$;

create or replace function public.support_couper()
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not est_coach() then raise exception 'reserve a l''entraineur'; end if;
  update support_acces set statut = 'termine', ferme_le = now() where owner = auth.uid() and statut in ('demande', 'accorde');
  return public.support_ma_demande();
end $$;

-- ---------- lecture du carnet pendant l'accès ----------
drop policy if exists "support lit" on public.docs;
create policy "support lit" on public.docs for select to authenticated using (public.support_actif(owner));

-- fichiers (PDF, images) : l'encadrant, comme avant, ou l'administrateur pendant un accès support
create or replace function public.enc_peut_lire_fichier(p_name text)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.encadrants e where e.uid = auth.uid() and e.actif and e.owner::text = split_part(p_name, '/', 1))
      or (public.est_admin() and exists (select 1 from public.support_acces s where s.owner::text = split_part(p_name, '/', 1)
            and s.admin = auth.uid() and s.statut = 'accorde' and s.expire_le > now()))
$$;

revoke all on function public.support_actif(uuid), public.admin_support_demander(uuid, text), public.admin_support_liste(),
  public.admin_support_ouvrir(uuid), public.support_ma_demande(), public.support_repondre(bigint, boolean, int), public.support_couper() from public, anon;
grant execute on function public.support_actif(uuid), public.admin_support_demander(uuid, text), public.admin_support_liste(),
  public.admin_support_ouvrir(uuid), public.support_ma_demande(), public.support_repondre(bigint, boolean, int), public.support_couper() to authenticated;
