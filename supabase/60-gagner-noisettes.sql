-- Script 60 (V.1.10.169) : gagner des noisettes (concours, badges, entraînements) et campagne « Les Noisettes du bénévolat ».
--  • boutique_reglages.gains : 'eteint', 'test' (seuls les détenteurs de la Noisette de Platine gagnent) ou 'actif' (tous les archers).
--  • Au départ : 'test'. Cédric l'allume dans l'ADMIN (Noisettes › Gagner).
--  • Chaque gain a une clé unique : on ne gagne jamais deux fois pour la même chose, une correction ajuste seulement la différence.
--  Peut être relancé sans risque.

alter table public.boutique_reglages add column if not exists gains text not null default 'test' check (gains in ('eteint', 'test', 'actif'));
alter table public.boutique_reglages add column if not exists gains_depuis date not null default current_date;
insert into public.boutique_reglages(owner) select public.admin_uid() where public.admin_uid() is not null on conflict do nothing;

create table if not exists public.noisette_gains (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  archer_id text not null, cle text not null, source text not null check (source in ('concours', 'mois', 'seance', 'campagne')),
  montant integer not null default 0 check (montant >= 0), carnet uuid not null, club_id text, semaine date, motif text not null default '',
  auteur uuid, created_at timestamptz not null default now(), unique (owner, archer_id, cle));
create index if not exists noisette_gains_semaine on public.noisette_gains (carnet, club_id, semaine) where source = 'seance';
create index if not exists noisette_gains_cle on public.noisette_gains (cle);
create table if not exists public.noisette_concours (
  carnet uuid not null, concours_id text not null, places jsonb not null default '{}'::jsonb, valide_le timestamptz not null default now(), auteur uuid,
  primary key (carnet, concours_id));
create table if not exists public.noisette_campagnes (
  id bigint generated always as identity primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  titre text not null, message text not null default '', debut date not null, fin date not null, noms_publics boolean not null default false,
  remise_le timestamptz, created_at timestamptz not null default now(), check (fin >= debut));
create unique index if not exists noisette_campagnes_an on public.noisette_campagnes (owner, (extract(year from debut)));
create table if not exists public.noisette_propositions (
  id bigint generated always as identity primary key,
  campagne_id bigint not null references public.noisette_campagnes(id) on delete cascade,
  carnet uuid not null, club_id text not null, archer_id text not null, raison text not null,
  statut text not null default 'proposee' check (statut in ('proposee', 'acceptee', 'refusee')), montant integer check (montant between 1 and 5000),
  auteur uuid, created_at timestamptz not null default now(), unique (campagne_id, archer_id));
alter table public.noisette_gains enable row level security;
alter table public.noisette_concours enable row level security;
alter table public.noisette_campagnes enable row level security;
alter table public.noisette_propositions enable row level security;
revoke all on public.noisette_gains, public.noisette_concours, public.noisette_campagnes, public.noisette_propositions from public, anon, authenticated;

-- ---------- fonctions internes ----------
create or replace function public.nz_jour() returns date language sql stable set search_path to 'public' as $$ select (now() at time zone 'Europe/Paris')::date $$;
create or replace function public.nz_mode() returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select gains from boutique_reglages where owner = public.admin_uid()), 'eteint') $$;

create or replace function public.nz_peut_gagner(p_carnet uuid, p_archer text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from docs d where d.owner = p_carnet and d.col = 'archers' and d.id = p_archer
    and case public.nz_mode() when 'eteint' then false
      else exists (select 1 from noisette_detenteurs n where n.owner = public.admin_uid() and n.archer_id = p_archer and n.actif)
        or (public.nz_mode() = 'actif' and coalesce(d.data->>'demo', '') <> 'true') end) $$;

-- le carnet où travaille la personne connectée : le sien, ou celui dont elle est entraîneur de club
create or replace function public.nz_mon_carnet() returns uuid language sql stable security definer set search_path to 'public' as $$
  select case when public.est_coach() then auth.uid() else (select owner from encadrants where uid = auth.uid() and actif and droits->>'role' = 'entraineur' order by created_at limit 1) end $$;
-- gains ouverts dans ce carnet (en mode test : seulement s'il a un détenteur)
create or replace function public.nz_carnet_ouvert(p_carnet uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select case public.nz_mode() when 'actif' then true when 'test' then exists (select 1 from noisette_detenteurs n join docs d on d.col = 'archers' and d.id = n.archer_id and d.owner = p_carnet
    where n.owner = public.admin_uid() and n.actif) else false end $$;
create or replace function public.nz_mon_club(p_carnet uuid, p_club text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from docs where owner = p_carnet and col = 'clubs' and id = p_club)
    and (p_carnet = auth.uid() or coalesce(public.enc_droits(p_carnet)->'clubs' ? p_club, false)) $$;
create or replace function public.nz_mon_archer(p_carnet uuid, p_archer text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from docs where owner = p_carnet and col = 'archers' and id = p_archer)
    and (p_carnet = auth.uid() or coalesce(public.enc_archer_ok(p_carnet, public.enc_droits(p_carnet), p_archer), false)) $$;
-- sa propre fiche : pas de don ni de proposition pour soi-même (sauf en mode test, pour essayer)
create or replace function public.nz_moi(p_carnet uuid, p_archer text) returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.nz_mode() <> 'test' and exists (select 1 from acces where owner = p_carnet and archer_id = p_archer and user_id = auth.uid()) $$;

-- amène un gain à son montant voulu ; renvoie ce qui a été ajouté ou retiré
create or replace function public.nz_gagner(p_carnet uuid, p_archer text, p_cle text, p_source text, p_cible integer, p_motif text, p_club text default null, p_semaine date default null)
returns integer language plpgsql security definer set search_path to 'public' as $$
declare o uuid := public.admin_uid(); g noisette_gains; d integer; s integer;
begin
  if p_cible > 0 and not public.nz_peut_gagner(p_carnet, p_archer) then return 0; end if;
  if p_cible > 0 then
    insert into noisette_gains(owner, archer_id, cle, source, carnet, club_id, semaine, motif, auteur)
      values (o, p_archer, p_cle, p_source, p_carnet, p_club, p_semaine, p_motif, auth.uid()) on conflict do nothing;
  end if;
  select * into g from noisette_gains where owner = o and archer_id = p_archer and cle = p_cle for update;
  if not found then return 0; end if;
  d := p_cible - g.montant;
  if d < 0 then -- jamais sous zéro : on ne reprend que ce qui reste
    select solde into s from noisette_soldes where owner = o and archer_id = p_archer for update;
    d := -least(-d, coalesce(s, 0));
  end if;
  if d = 0 then return 0; end if;
  perform public.nz_mouvement(o, p_archer, d, case when d > 0 then 'credit' else 'debit' end, left(p_motif, 200), null);
  update noisette_gains set montant = montant + d, motif = p_motif where id = g.id;
  return d;
end $$;

-- badges : le plus haut seulement, une fois par mois (lancé chaque nuit ; un badge reçu en cours de mois compte pour ce mois)
create or replace function public.nz_mensuel() returns integer language plpgsql security definer set search_path to 'public' as $$
declare r record; n integer := 0; m text := to_char(public.nz_jour(), 'YYYY-MM'); deja integer;
begin
  if public.nz_mode() = 'eteint' then return 0; end if;
  for r in select d.owner, d.id, case when b->>'partenaire' = 'true' then 50 when b->>'contributeur' = 'true' then 25 when b->>'testeur' = 'true' then 10 end v
      from docs d join coach c on c.uid = d.owner and c.actif cross join lateral (select d.data->'espace'->'badges' b) x
      where d.col = 'archers' and coalesce(d.data->>'actif', '') <> 'false' and (b->>'partenaire' = 'true' or b->>'contributeur' = 'true' or b->>'testeur' = 'true') loop
    select montant into deja from noisette_gains where owner = public.admin_uid() and archer_id = r.id and cle = 'mois:' || m;
    if r.v > coalesce(deja, 0) and public.nz_gagner(r.owner, r.id, 'mois:' || m, 'mois', r.v,
        case r.v when 50 then 'Badge Partenaire' when 25 then 'Badge Contributeur' else 'Badge Testeur' end || ' : ' || to_char(public.nz_jour(), 'MM/YYYY')) <> 0 then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- ---------- entraîneur ----------
create or replace function public.nz_coach_etat() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare k uuid := public.nz_mon_carnet(); lundi date := date_trunc('week', public.nz_jour())::date; c noisette_campagnes;
begin
  if k is null or not public.nz_carnet_ouvert(k) then return jsonb_build_object('ouvert', false); end if;
  select * into c from noisette_campagnes where owner = public.admin_uid() and debut <= public.nz_jour() and (fin >= public.nz_jour() or remise_le is null or remise_le > now() - interval '60 days') order by debut desc limit 1;
  return jsonb_build_object('ouvert', true, 'mode', public.nz_mode(), 'depuis', (select gains_depuis from boutique_reglages where owner = public.admin_uid()),
    'concours', coalesce((select jsonb_object_agg(concours_id, jsonb_build_object('places', places, 'le', valide_le)) from noisette_concours where carnet = k), '{}'::jsonb),
    'seances', coalesce((select jsonb_agg(jsonb_build_object('seance', split_part(cle, ':', 3), 'archer', archer_id, 'club', club_id, 'semaine', semaine, 'montant', montant, 'motif', motif))
      from noisette_gains where carnet = k and source = 'seance' and montant > 0 and semaine >= lundi - 7 and public.nz_mon_club(k, club_id)), '[]'::jsonb),
    'campagne', case when c.id is null then null else jsonb_build_object('id', c.id, 'titre', c.titre, 'message', c.message, 'debut', c.debut, 'fin', c.fin, 'ouverte', c.remise_le is null and public.nz_jour() <= c.fin, 'remise', c.remise_le) end,
    'propositions', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'club', p.club_id, 'archer', p.archer_id, 'raison', p.raison,
        'statut', case when c.remise_le is null then 'proposee' else p.statut end, 'montant', case when c.remise_le is null then null else p.montant end) order by p.id)
      from noisette_propositions p where p.campagne_id = c.id and p.carnet = k and public.nz_mon_club(k, p.club_id)), '[]'::jsonb));
end $$;

create or replace function public.nz_coach_concours(p_concours text) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare k uuid := public.nz_mon_carnet(); c jsonb; deja noisette_concours; r record; pl integer; v integer; d integer; res jsonb := '[]'; places jsonb; titre text; cle text := 'concours:' || k || ':' || p_concours;
begin
  if k is null or not public.nz_carnet_ouvert(k) then raise exception 'gains fermes'; end if;
  select data into c from docs where owner = k and col = 'concours' and id = p_concours for update;
  if c is null or not (k = auth.uid() or public.enc_peut(k, 'concours', p_concours, c, true)) then raise exception 'acces refuse'; end if;
  if not coalesce((c->>'officiel')::boolean, coalesce(c->>'federation', '') <> '') then raise exception 'concours non officiel'; end if;
  if (c->>'date')::date > public.nz_jour() then raise exception 'concours a venir'; end if;
  select * into deja from noisette_concours where carnet = k and concours_id = p_concours;
  if deja.carnet is null and coalesce(nullif(c->>'dateFin', ''), c->>'date')::date < (select gains_depuis from boutique_reglages where owner = public.admin_uid()) then raise exception 'concours trop ancien'; end if;
  titre := left(coalesce(nullif(trim(c->>'nom'), ''), nullif(trim(c->>'lieu'), ''), 'Concours'), 100);
  places := coalesce(deja.places, '{}'::jsonb);
  for r in select coalesce(e.key, g.archer_id) aid, e.value->>'place' place
      from jsonb_each(case when jsonb_typeof(c->'resultats') = 'object' then c->'resultats' else '{}'::jsonb end) e
      full join (select archer_id from noisette_gains x where x.cle = 'concours:' || k || ':' || p_concours) g on g.archer_id = e.key loop
    if not public.nz_mon_archer(k, r.aid) then continue; end if;
    pl := substring(coalesce(r.place, '') from '^\s*(\d{1,4})')::integer;
    v := case pl when 1 then 200 when 2 then 150 when 3 then 100 else 0 end;
    d := public.nz_gagner(k, r.aid, cle, 'concours', v, case pl when 1 then '1re place' when 2 then '2e place' when 3 then '3e place' else 'Résultat corrigé' end || ' : ' || titre);
    places := places || jsonb_build_object(r.aid, coalesce(r.place, ''));
    if d <> 0 then res := res || jsonb_build_object('archer', r.aid, 'ajout', d); end if;
  end loop;
  insert into noisette_concours(carnet, concours_id, places, auteur) values (k, p_concours, places, auth.uid())
    on conflict (carnet, concours_id) do update set places = excluded.places, valide_le = now(), auteur = excluded.auteur;
  return res;
end $$;

-- 10 noisettes, 3 présents par séance, 100 par club et par semaine (celle de la séance), au plus tard 7 jours après
create or replace function public.nz_coach_seance(p_seance text, p_archer text, p_motif text, p_donner boolean) returns integer language plpgsql security definer set search_path to 'public' as $$
declare k uuid := public.nz_mon_carnet(); s jsonb; j date; sem date; club text; cle text := 'seance:' || k || ':' || p_seance; d integer; m text := left(trim(coalesce(p_motif, '')), 120);
begin
  if k is null or not public.nz_carnet_ouvert(k) then raise exception 'gains fermes'; end if;
  select data into s from docs where owner = k and col = 'seances' and id = p_seance;
  if s is null or not (k = auth.uid() or public.enc_peut(k, 'seances', p_seance, s, true)) then raise exception 'acces refuse'; end if;
  j := (s->>'date')::date; sem := date_trunc('week', j)::date; club := s->>'clubId';
  if j > public.nz_jour() then raise exception 'seance a venir'; end if;
  if j < public.nz_jour() - 7 then raise exception 'seance trop ancienne'; end if;
  perform pg_advisory_xact_lock(hashtextextended('nz:' || k || ':' || club, 0));
  if not p_donner then return public.nz_gagner(k, p_archer, cle, 'seance', 0, 'Annulé par l''entraîneur'); end if;
  if m = '' then raise exception 'motif obligatoire'; end if;
  if not public.nz_mon_archer(k, p_archer) then raise exception 'acces refuse'; end if;
  if public.nz_moi(k, p_archer) then raise exception 'pas pour soi-meme'; end if;
  if not coalesce(s->'presents' ? p_archer, false) then raise exception 'archer absent'; end if;
  if not public.nz_peut_gagner(k, p_archer) then raise exception 'archer non concerne'; end if;
  if (select count(*) from noisette_gains g where g.carnet = k and g.cle = 'seance:' || k || ':' || p_seance and g.montant > 0 and g.archer_id <> p_archer) >= 3 then raise exception 'maximum 3 par seance'; end if;
  if (select coalesce(sum(montant), 0) from noisette_gains g where g.carnet = k and g.club_id = club and g.source = 'seance' and g.semaine = sem and not (g.cle = 'seance:' || k || ':' || p_seance and g.archer_id = p_archer)) + 10 > 100 then raise exception 'maximum semaine'; end if;
  return public.nz_gagner(k, p_archer, cle, 'seance', 10, m, club, sem);
end $$;

create or replace function public.nz_coach_proposer(p_campagne bigint, p_club text, p_archer text, p_raison text) returns void language plpgsql security definer set search_path to 'public' as $$
declare k uuid := public.nz_mon_carnet(); c noisette_campagnes; r text := left(trim(coalesce(p_raison, '')), 500);
begin
  if k is null or not public.nz_carnet_ouvert(k) then raise exception 'gains fermes'; end if;
  select * into c from noisette_campagnes where id = p_campagne and owner = public.admin_uid() for update;
  if c.id is null or c.remise_le is not null or public.nz_jour() not between c.debut and c.fin then raise exception 'campagne fermee'; end if;
  if not public.nz_mon_club(k, p_club) or not public.nz_mon_archer(k, p_archer) then raise exception 'acces refuse'; end if;
  if not exists (select 1 from docs where owner = k and col = 'archers' and id = p_archer and data->'clubIds' ? p_club) then raise exception 'archer hors du club'; end if;
  if public.nz_moi(k, p_archer) then raise exception 'pas pour soi-meme'; end if;
  if length(r) < 10 then raise exception 'raison obligatoire'; end if;
  if exists (select 1 from noisette_propositions where campagne_id = c.id and archer_id = p_archer) then raise exception 'deja propose'; end if;
  if (select count(*) from noisette_propositions where campagne_id = c.id and carnet = k and club_id = p_club) >= 5 then raise exception 'maximum 5 par club'; end if;
  insert into noisette_propositions(campagne_id, carnet, club_id, archer_id, raison, auteur) values (c.id, k, p_club, p_archer, r, auth.uid());
end $$;
create or replace function public.nz_coach_retirer(p_id bigint) returns void language plpgsql security definer set search_path to 'public' as $$
declare k uuid := public.nz_mon_carnet();
begin
  delete from noisette_propositions p using noisette_campagnes c where p.id = p_id and c.id = p.campagne_id and p.carnet = k and public.nz_mon_club(k, p.club_id)
    and c.remise_le is null and public.nz_jour() between c.debut and c.fin;
  if not found then raise exception 'acces refuse'; end if;
end $$;

-- ---------- ADMIN ----------
create or replace function public.nz_admin_gains() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare o uuid := auth.uid();
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  return jsonb_build_object('mode', public.nz_mode(), 'depuis', (select gains_depuis from boutique_reglages where owner = o),
    'bilan', coalesce((select jsonb_object_agg(source, n) from (select source, sum(montant) n from noisette_gains where owner = o group by source) x), '{}'::jsonb),
    'campagnes', coalesce((select jsonb_agg(to_jsonb(c) - 'owner' order by c.debut desc) from noisette_campagnes c where owner = o), '[]'::jsonb),
    'propositions', coalesce((select jsonb_agg(to_jsonb(p) - 'auteur' || jsonb_build_object('nom', trim(coalesce(a.data->>'prenom', '') || ' ' || coalesce(a.data->>'nom', '')), 'club', cl.data->>'nom',
        'entraineur', (select data->>'nom' from docs where owner = p.carnet and col = 'parametres' and id = 'general'), 'peut', public.nz_peut_gagner(p.carnet, p.archer_id)) order by cl.data->>'nom', p.id)
      from noisette_propositions p join noisette_campagnes c on c.id = p.campagne_id and c.owner = o
      left join docs a on a.owner = p.carnet and a.col = 'archers' and a.id = p.archer_id left join docs cl on cl.owner = p.carnet and cl.col = 'clubs' and cl.id = p.club_id), '[]'::jsonb));
end $$;
create or replace function public.nz_admin_gains_mode(p_mode text) returns integer language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  if p_mode is null or p_mode not in ('eteint', 'test', 'actif') then raise exception 'mode invalide'; end if;
  insert into boutique_reglages(owner) values (auth.uid()) on conflict do nothing;
  update boutique_reglages set gains_depuis = case when p_mode = 'actif' and gains <> 'actif' then public.nz_jour() else gains_depuis end, gains = p_mode, updated_at = now() where owner = auth.uid();
  return public.nz_mensuel();
end $$;
create or replace function public.nz_admin_campagne(p_id bigint, p jsonb, p_suppr boolean default false) returns void language plpgsql security definer set search_path to 'public' as $$
declare t text := left(trim(coalesce(p->>'titre', '')), 80); c noisette_campagnes;
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  if p_id is not null then
    select * into c from noisette_campagnes where id = p_id and owner = auth.uid() for update;
    if c.id is null then raise exception 'campagne introuvable'; end if;
    if c.remise_le is not null then raise exception 'remise deja faite'; end if;
    if p_suppr then delete from noisette_campagnes where id = p_id; return; end if;
  end if;
  if t = '' then raise exception 'titre obligatoire'; end if;
  if (p->>'fin')::date < (p->>'debut')::date then raise exception 'dates invalides'; end if;
  if exists (select 1 from noisette_campagnes where owner = auth.uid() and id is distinct from p_id and extract(year from debut) = extract(year from (p->>'debut')::date)) then raise exception 'une campagne par an'; end if;
  if p_id is null then
    insert into noisette_campagnes(owner, titre, message, debut, fin, noms_publics) values (auth.uid(), t, left(trim(coalesce(p->>'message', '')), 600), (p->>'debut')::date, (p->>'fin')::date, coalesce((p->>'noms_publics')::boolean, false));
  else
    update noisette_campagnes set titre = t, message = left(trim(coalesce(p->>'message', '')), 600), debut = (p->>'debut')::date, fin = (p->>'fin')::date, noms_publics = coalesce((p->>'noms_publics')::boolean, false) where id = p_id;
  end if;
end $$;
create or replace function public.nz_admin_proposition(p_id bigint, p_statut text, p_montant integer) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  if p_statut is null or p_statut not in ('proposee', 'acceptee', 'refusee') then raise exception 'statut invalide'; end if;
  if p_statut = 'acceptee' and coalesce(p_montant, 0) not between 1 and 5000 then raise exception 'montant invalide'; end if;
  update noisette_propositions p set statut = p_statut, montant = case when p_statut = 'acceptee' then p_montant end
    from noisette_campagnes c where p.id = p_id and c.id = p.campagne_id and c.owner = auth.uid() and c.remise_le is null;
  if not found then raise exception 'proposition introuvable'; end if;
end $$;
create or replace function public.nz_admin_remise(p_campagne bigint) returns integer language plpgsql security definer set search_path to 'public' as $$
declare c noisette_campagnes; r record; n integer := 0;
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  select * into c from noisette_campagnes where id = p_campagne and owner = auth.uid() for update;
  if c.id is null then raise exception 'campagne introuvable'; end if;
  if c.remise_le is not null then raise exception 'remise deja faite'; end if;
  if exists (select 1 from noisette_propositions where campagne_id = c.id and statut = 'proposee') then raise exception 'propositions a traiter'; end if;
  if not exists (select 1 from noisette_propositions where campagne_id = c.id and statut = 'acceptee') then raise exception 'aucune recompense'; end if;
  if exists (select 1 from noisette_propositions where campagne_id = c.id and statut = 'acceptee' and not public.nz_peut_gagner(carnet, archer_id)) then raise exception 'mode test'; end if;
  for r in select * from noisette_propositions where campagne_id = c.id and statut = 'acceptee' loop
    perform public.nz_gagner(r.carnet, r.archer_id, 'campagne:' || c.id, 'campagne', r.montant, c.titre, r.club_id); n := n + 1;
  end loop;
  update noisette_campagnes set remise_le = now() where id = c.id;
  return n;
end $$;

-- ---------- archer : solde et historique pour tous, boutique réservée à la Noisette de Platine ----------
do $m$ begin
  if to_regprocedure('public.nz_archer_etat_boutique(uuid,text)') is null then
    alter function public.nz_archer_etat(uuid, text) rename to nz_archer_etat_boutique;
  end if;
end $m$;
create or replace function public.nz_archer_etat(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare e jsonb; o uuid := public.admin_uid(); peut boolean; c noisette_campagnes; p noisette_propositions;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  e := public.nz_archer_etat_boutique(p_owner, p_archer);
  peut := public.nz_peut_gagner(p_owner, p_archer);
  if (e->>'actif')::boolean is not true and (peut or exists (select 1 from noisette_gains where owner = o and archer_id = p_archer and public.nz_mode() = 'actif')) then
    e := e || jsonb_build_object('solde', coalesce((select solde from noisette_soldes where owner = o and archer_id = p_archer), 0),
      'mouvements', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'montant', m.montant, 'type', m.type, 'motif', m.motif, 'solde_apres', m.solde_apres, 'created_at', m.created_at) order by m.created_at desc)
        from noisette_mouvements m where owner = o and archer_id = p_archer), '[]'::jsonb));
  end if;
  e := e || jsonb_build_object('gains', peut);
  if not peut then return e; end if;
  select * into c from noisette_campagnes where owner = o and ((remise_le is null and public.nz_jour() between debut and fin) or remise_le > now() - interval '60 days') order by debut desc limit 1;
  if c.id is null then return e; end if;
  if c.remise_le is null then return e || jsonb_build_object('campagne', jsonb_build_object('id', c.id, 'titre', c.titre, 'message', c.message, 'fin', c.fin)); end if;
  select * into p from noisette_propositions where campagne_id = c.id and archer_id = p_archer and statut = 'acceptee';
  return e || jsonb_build_object('remise', jsonb_build_object('id', c.id, 'titre', c.titre, 'raison', p.raison, 'montant', p.montant,
    'laureats', case when c.noms_publics then coalesce((select jsonb_agg(trim(coalesce(d.data->>'prenom', '') || ' ' || left(coalesce(d.data->>'nom', ''), 1)) order by d.data->>'prenom')
      from noisette_propositions q join docs d on d.owner = q.carnet and d.col = 'archers' and d.id = q.archer_id where q.campagne_id = c.id and q.carnet = p_owner and q.statut = 'acceptee'), '[]'::jsonb) else '[]'::jsonb end));
end $$;

-- ---------- droits ----------
do $g$ declare f text; begin
  foreach f in array array['nz_jour()', 'nz_mode()', 'nz_peut_gagner(uuid,text)', 'nz_mon_carnet()', 'nz_carnet_ouvert(uuid)', 'nz_mon_club(uuid,text)', 'nz_mon_archer(uuid,text)', 'nz_moi(uuid,text)',
      'nz_gagner(uuid,text,text,text,integer,text,text,date)', 'nz_mensuel()', 'nz_archer_etat_boutique(uuid,text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['nz_coach_etat()', 'nz_coach_concours(text)', 'nz_coach_seance(text,text,text,boolean)', 'nz_coach_proposer(bigint,text,text,text)', 'nz_coach_retirer(bigint)',
      'nz_admin_gains()', 'nz_admin_gains_mode(text)', 'nz_admin_campagne(bigint,jsonb,boolean)', 'nz_admin_proposition(bigint,text,integer)', 'nz_admin_remise(bigint)', 'nz_archer_etat(uuid,text)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated'; end loop;
end $g$;

-- chaque nuit : noisettes du mois pour les badges
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('noisettes-du-mois', '10 3 * * *', 'select public.nz_mensuel()');
