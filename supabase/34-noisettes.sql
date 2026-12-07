-- V.1.10.79 (essai) : Noisette de Platine, monnaie « Noisettes » et boutique fictive Dumoulin Consulting
--  • La Noisette de Platine est une distinction à part : elle ne touche pas aux badges Bronze / Argent / Or
--    (rangés dans la fiche de l'archer) et n'est enregistrée que dans ces tables, que seules les fonctions ci-dessous modifient.
--  • Administration : seulement le propriétaire du carnet (auth.uid() = owner) ; les encadrants n'y ont pas accès.
--  • Archer : seulement un compte relié à l'archer (table acces), et seulement s'il détient la Noisette de Platine.
--  • Soldes en nombres entiers, jamais négatifs ; chaque opération est journalisée (date, motif, auteur).
--  • Retirer la Noisette garde le solde et l'historique ; la redonner les retrouve.

create table if not exists public.noisette_detenteurs (
  owner uuid not null references auth.users(id) on delete cascade,
  archer_id text not null,
  actif boolean not null default true,
  visible boolean not null default true,
  attribue_le timestamptz,
  retire_le timestamptz,
  primary key (owner, archer_id));

create table if not exists public.noisette_journal (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  archer_id text not null,
  action text not null check (action in ('attribution', 'retrait', 'affichage', 'masquage')),
  motif text,
  auteur uuid,
  created_at timestamptz not null default now());

create table if not exists public.noisette_soldes (
  owner uuid not null references auth.users(id) on delete cascade,
  archer_id text not null,
  solde integer not null default 0 check (solde >= 0),
  primary key (owner, archer_id));

create table if not exists public.boutique_reglages (
  owner uuid primary key references auth.users(id) on delete cascade,
  active boolean not null default true,
  dotation integer not null default 0 check (dotation >= 0),
  nom text not null default 'Boutique des noisettes',
  presentation text not null default '',
  message_vide text not null default 'De nouvelles surprises arriveront prochainement dans la boutique des noisettes !',
  badge_img text,
  updated_at timestamptz not null default now());

create table if not exists public.boutique_categories (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  nom text not null,
  ordre integer not null default 0);

create table if not exists public.boutique_articles (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  nom text not null,
  desc_courte text not null default '',
  desc_longue text not null default '',
  image text,
  categorie_id bigint references public.boutique_categories(id) on delete set null,
  prix integer not null default 0 check (prix >= 0),
  stock integer check (stock is null or stock >= 0),           -- null = illimité
  limite_par_archer integer check (limite_par_archer is null or limite_par_archer > 0),
  debut date,
  fin date,
  ordre integer not null default 0,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'publie', 'desactive', 'archive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now());

create table if not exists public.boutique_acquisitions (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  archer_id text not null,
  article_id bigint references public.boutique_articles(id) on delete set null,
  nom text not null,          -- copie au moment de l'achat : modifier ou archiver l'article ne change rien après coup
  prix integer not null,
  image text,
  cle text not null,          -- identifiant unique de la demande (évite les doubles achats)
  statut text not null default 'active' check (statut in ('active', 'annulee')),
  rembourse boolean not null default false,
  motif_annulation text,
  annule_par uuid,
  annulee_le timestamptz,
  created_at timestamptz not null default now(),
  unique (owner, archer_id, cle));

create table if not exists public.noisette_mouvements (
  id bigserial primary key,
  owner uuid not null references auth.users(id) on delete cascade,
  archer_id text not null,
  montant integer not null check (montant <> 0),   -- positif = reçu, négatif = dépensé
  type text not null check (type in ('credit', 'debit', 'dotation', 'achat', 'remboursement')),
  motif text not null default '',
  auteur uuid,
  acquisition_id bigint references public.boutique_acquisitions(id) on delete set null,
  solde_apres integer not null,
  created_at timestamptz not null default now());

create index if not exists noisette_mvt_archer on public.noisette_mouvements (owner, archer_id, created_at desc);
create index if not exists boutique_acq_archer on public.boutique_acquisitions (owner, archer_id, created_at desc);

-- Aucune lecture ni écriture directe : tout passe par les fonctions (security definer) ci-dessous
alter table public.noisette_detenteurs enable row level security;
alter table public.noisette_journal enable row level security;
alter table public.noisette_soldes enable row level security;
alter table public.noisette_mouvements enable row level security;
alter table public.boutique_reglages enable row level security;
alter table public.boutique_categories enable row level security;
alter table public.boutique_articles enable row level security;
alter table public.boutique_acquisitions enable row level security;

-- ---------- outils internes ----------
-- l'entraîneur connecté possède bien cet archer
create or replace function public.nz_est_admin(p_archer text) returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null and exists (select 1 from docs where owner = auth.uid() and col = 'archers' and id = p_archer)
$$;
-- mouvement de noisettes (solde verrouillé, jamais négatif)
create or replace function public.nz_mouvement(p_owner uuid, p_archer text, p_montant integer, p_type text, p_motif text, p_acq bigint) returns integer language plpgsql security definer set search_path = public as $$
declare s integer;
begin
  if p_montant = 0 then raise exception 'montant nul'; end if;
  insert into noisette_soldes(owner, archer_id, solde) values (p_owner, p_archer, 0) on conflict do nothing;
  select solde into s from noisette_soldes where owner = p_owner and archer_id = p_archer for update;
  if s + p_montant < 0 then raise exception 'solde insuffisant'; end if;
  update noisette_soldes set solde = s + p_montant where owner = p_owner and archer_id = p_archer;
  insert into noisette_mouvements(owner, archer_id, montant, type, motif, auteur, acquisition_id, solde_apres)
    values (p_owner, p_archer, p_montant, p_type, coalesce(p_motif, ''), auth.uid(), p_acq, s + p_montant);
  return s + p_montant;
end $$;
revoke all on function public.nz_mouvement(uuid, text, integer, text, text, bigint) from public, anon, authenticated;

-- ---------- administration (entraîneur propriétaire du carnet) ----------
create or replace function public.nz_admin_etat() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o uuid := auth.uid();
begin
  if o is null then raise exception 'non connecte'; end if;
  return jsonb_build_object(
    'reglages', coalesce((select to_jsonb(r) - 'owner' from boutique_reglages r where owner = o),
                         jsonb_build_object('active', true, 'dotation', 0, 'nom', 'Boutique des noisettes', 'presentation', '',
                           'message_vide', 'De nouvelles surprises arriveront prochainement dans la boutique des noisettes !', 'badge_img', null)),
    'detenteurs', coalesce((select jsonb_agg(jsonb_build_object('archer_id', d.archer_id, 'actif', d.actif, 'visible', d.visible, 'attribue_le', d.attribue_le, 'retire_le', d.retire_le)) from noisette_detenteurs d where owner = o), '[]'::jsonb),
    'soldes', coalesce((select jsonb_object_agg(archer_id, solde) from noisette_soldes where owner = o), '{}'::jsonb),
    'categories', coalesce((select jsonb_agg(to_jsonb(c) - 'owner' order by c.ordre, c.nom) from boutique_categories c where owner = o), '[]'::jsonb),
    'articles', coalesce((select jsonb_agg(to_jsonb(a) - 'owner' order by a.ordre, a.id) from boutique_articles a where owner = o), '[]'::jsonb),
    'acquisitions', coalesce((select jsonb_agg(to_jsonb(q) - 'owner' - 'image' order by q.created_at desc) from (select * from boutique_acquisitions where owner = o order by created_at desc limit 300) q), '[]'::jsonb),
    'mouvements', coalesce((select jsonb_agg(to_jsonb(m) - 'owner' order by m.created_at desc) from (select * from noisette_mouvements where owner = o order by created_at desc limit 300) m), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(to_jsonb(j) - 'owner' order by j.created_at desc) from (select * from noisette_journal where owner = o order by created_at desc limit 300) j), '[]'::jsonb));
end $$;

-- attribuer (p_actif = true) ou retirer (false) la Noisette de Platine
create or replace function public.nz_admin_badge(p_archer text, p_actif boolean, p_motif text) returns void language plpgsql security definer set search_path = public as $$
declare o uuid := auth.uid(); deja boolean; dot integer;
begin
  if not public.nz_est_admin(p_archer) then raise exception 'acces refuse'; end if;
  select true into deja from noisette_detenteurs where owner = o and archer_id = p_archer;
  insert into noisette_detenteurs(owner, archer_id, actif, attribue_le, retire_le)
    values (o, p_archer, p_actif, case when p_actif then now() end, case when not p_actif then now() end)
    on conflict (owner, archer_id) do update set actif = excluded.actif,
      attribue_le = case when excluded.actif then now() else noisette_detenteurs.attribue_le end,
      retire_le = case when excluded.actif then noisette_detenteurs.retire_le else now() end;
  insert into noisette_journal(owner, archer_id, action, motif, auteur) values (o, p_archer, case when p_actif then 'attribution' else 'retrait' end, coalesce(p_motif, ''), o);
  -- dotation initiale : seulement à la toute première attribution
  if p_actif and deja is null then
    select dotation into dot from boutique_reglages where owner = o;
    if coalesce(dot, 0) > 0 then perform public.nz_mouvement(o, p_archer, dot, 'dotation', 'Dotation initiale', null); end if;
  end if;
end $$;

-- créditer (montant > 0) ou débiter (montant < 0), motif obligatoire
create or replace function public.nz_admin_mouvement(p_archer text, p_montant integer, p_motif text) returns integer language plpgsql security definer set search_path = public as $$
begin
  if not public.nz_est_admin(p_archer) then raise exception 'acces refuse'; end if;
  if coalesce(trim(p_motif), '') = '' then raise exception 'motif obligatoire'; end if;
  return public.nz_mouvement(auth.uid(), p_archer, p_montant, case when p_montant > 0 then 'credit' else 'debit' end, trim(p_motif), null);
end $$;

create or replace function public.nz_admin_reglages(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare o uuid := auth.uid();
begin
  if o is null then raise exception 'non connecte'; end if;
  insert into boutique_reglages(owner) values (o) on conflict do nothing;
  update boutique_reglages set
    active = coalesce((p->>'active')::boolean, active),
    dotation = greatest(0, coalesce((p->>'dotation')::integer, dotation)),
    nom = coalesce(nullif(trim(p->>'nom'), ''), nom),
    presentation = coalesce(p->>'presentation', presentation),
    message_vide = coalesce(nullif(trim(p->>'message_vide'), ''), message_vide),
    badge_img = case when p ? 'badge_img' then nullif(p->>'badge_img', '') else badge_img end,
    updated_at = now()
  where owner = o;
end $$;

-- catégorie : créer (p_id null), renommer, ou supprimer (p_suppr)
create or replace function public.nz_admin_categorie(p_id bigint, p_nom text, p_ordre integer, p_suppr boolean) returns bigint language plpgsql security definer set search_path = public as $$
declare o uuid := auth.uid(); r bigint;
begin
  if o is null then raise exception 'non connecte'; end if;
  if p_suppr then delete from boutique_categories where id = p_id and owner = o; return p_id; end if;
  if coalesce(trim(p_nom), '') = '' then raise exception 'nom obligatoire'; end if;
  if p_id is null then insert into boutique_categories(owner, nom, ordre) values (o, trim(p_nom), coalesce(p_ordre, 0)) returning id into r;
  else update boutique_categories set nom = trim(p_nom), ordre = coalesce(p_ordre, ordre) where id = p_id and owner = o returning id into r; end if;
  return r;
end $$;

-- article : créer (p_id null) ou modifier ; les achats déjà faits gardent leur nom et leur prix
create or replace function public.nz_admin_article(p_id bigint, p jsonb) returns bigint language plpgsql security definer set search_path = public as $$
declare o uuid := auth.uid(); r bigint;
begin
  if o is null then raise exception 'non connecte'; end if;
  if coalesce(trim(p->>'nom'), '') = '' then raise exception 'nom obligatoire'; end if;
  if p_id is null then
    insert into boutique_articles(owner, nom) values (o, trim(p->>'nom')) returning id into r;
  else
    select id into r from boutique_articles where id = p_id and owner = o;
    if r is null then raise exception 'article introuvable'; end if;
  end if;
  update boutique_articles set
    nom = trim(p->>'nom'),
    desc_courte = coalesce(p->>'desc_courte', ''),
    desc_longue = coalesce(p->>'desc_longue', ''),
    image = nullif(p->>'image', ''),
    categorie_id = (select id from boutique_categories where id = nullif(p->>'categorie_id', '')::bigint and owner = o),
    prix = greatest(0, coalesce((p->>'prix')::integer, 0)),
    stock = case when nullif(p->>'stock', '') is null then null else greatest(0, (p->>'stock')::integer) end,
    limite_par_archer = case when coalesce((p->>'limite_par_archer')::integer, 0) > 0 then (p->>'limite_par_archer')::integer end,
    debut = nullif(p->>'debut', '')::date,
    fin = nullif(p->>'fin', '')::date,
    ordre = coalesce((p->>'ordre')::integer, 0),
    statut = coalesce(nullif(p->>'statut', ''), 'brouillon'),
    updated_at = now()
  where id = r;
  return r;
end $$;

-- annuler un achat (et rembourser si demandé) ; le stock est rendu s'il est limité
create or replace function public.nz_admin_annuler(p_acq bigint, p_motif text, p_rembourser boolean) returns void language plpgsql security definer set search_path = public as $$
declare o uuid := auth.uid(); q boutique_acquisitions;
begin
  select * into q from boutique_acquisitions where id = p_acq and owner = o for update;
  if q.id is null then raise exception 'achat introuvable'; end if;
  if q.statut = 'annulee' then raise exception 'achat deja annule'; end if;
  update boutique_acquisitions set statut = 'annulee', rembourse = p_rembourser, motif_annulation = coalesce(p_motif, ''), annule_par = o, annulee_le = now() where id = q.id;
  update boutique_articles set stock = stock + 1 where id = q.article_id and owner = o and stock is not null;
  if p_rembourser and q.prix > 0 then perform public.nz_mouvement(o, q.archer_id, q.prix, 'remboursement', 'Remboursement : ' || q.nom || coalesce(' — ' || nullif(p_motif, ''), ''), q.id); end if;
end $$;

-- ---------- archer (compte relié, détenteur de la Noisette) ----------
create or replace function public.nz_archer_ok(p_owner uuid, p_archer text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer)
$$;

create or replace function public.nz_archer_etat(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d noisette_detenteurs; r boutique_reglages;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  select * into d from noisette_detenteurs where owner = p_owner and archer_id = p_archer;
  if d.archer_id is null or not d.actif then return jsonb_build_object('actif', false); end if;
  select * into r from boutique_reglages where owner = p_owner;
  return jsonb_build_object(
    'actif', true, 'visible', d.visible, 'attribue_le', d.attribue_le,
    'badge_img', r.badge_img,
    'solde', coalesce((select solde from noisette_soldes where owner = p_owner and archer_id = p_archer), 0),
    'mouvements', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'montant', m.montant, 'type', m.type, 'motif', m.motif, 'solde_apres', m.solde_apres, 'created_at', m.created_at) order by m.created_at desc)
                            from noisette_mouvements m where owner = p_owner and archer_id = p_archer), '[]'::jsonb),
    'acquisitions', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'article_id', q.article_id, 'nom', q.nom, 'prix', q.prix, 'image', q.image, 'statut', q.statut, 'rembourse', q.rembourse, 'created_at', q.created_at) order by q.created_at desc)
                              from boutique_acquisitions q where owner = p_owner and archer_id = p_archer), '[]'::jsonb),
    'boutique', jsonb_build_object('active', coalesce(r.active, true), 'nom', coalesce(r.nom, 'Boutique des noisettes'), 'presentation', coalesce(r.presentation, ''),
                  'message_vide', coalesce(r.message_vide, 'De nouvelles surprises arriveront prochainement dans la boutique des noisettes !')),
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'nom', c.nom) order by c.ordre, c.nom) from boutique_categories c where owner = p_owner), '[]'::jsonb),
    'articles', case when coalesce(r.active, true) then coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'nom', a.nom, 'desc_courte', a.desc_courte, 'desc_longue', a.desc_longue, 'image', a.image,
                     'categorie_id', a.categorie_id, 'prix', a.prix, 'stock', a.stock, 'limite_par_archer', a.limite_par_archer, 'fin', a.fin,
                     'deja', (select count(*) from boutique_acquisitions q where q.owner = p_owner and q.archer_id = p_archer and q.article_id = a.id and q.statut = 'active')) order by a.ordre, a.id)
                   from boutique_articles a where owner = p_owner and statut = 'publie' and (debut is null or debut <= current_date) and (fin is null or fin >= current_date)), '[]'::jsonb) else '[]'::jsonb end);
end $$;

create or replace function public.nz_archer_afficher(p_owner uuid, p_archer text, p_visible boolean) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  update noisette_detenteurs set visible = p_visible where owner = p_owner and archer_id = p_archer and actif;
  if found then insert into noisette_journal(owner, archer_id, action, auteur) values (p_owner, p_archer, case when p_visible then 'affichage' else 'masquage' end, auth.uid()); end if;
end $$;

-- achat : tout ou rien (badge, boutique ouverte, article disponible, stock, limite, solde) ; p_cle évite les doubles achats
create or replace function public.nz_archer_acheter(p_owner uuid, p_archer text, p_article bigint, p_cle text) returns jsonb language plpgsql security definer set search_path = public as $$
declare a boutique_articles; q bigint; n integer; s integer; actif boolean; ouverte boolean;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  if coalesce(p_cle, '') = '' then raise exception 'cle manquante'; end if;
  select id into q from boutique_acquisitions where owner = p_owner and archer_id = p_archer and cle = p_cle;
  if q is not null then return jsonb_build_object('acquisition', q, 'deja', true, 'solde', (select solde from noisette_soldes where owner = p_owner and archer_id = p_archer)); end if;
  select d.actif into actif from noisette_detenteurs d where owner = p_owner and archer_id = p_archer;
  if not coalesce(actif, false) then raise exception 'reserve a la noisette de platine'; end if;
  select coalesce(r.active, true) into ouverte from boutique_reglages r where owner = p_owner;
  if not coalesce(ouverte, true) then raise exception 'boutique fermee'; end if;
  select * into a from boutique_articles where id = p_article and owner = p_owner for update;
  if a.id is null or a.statut <> 'publie' or (a.debut is not null and a.debut > current_date) or (a.fin is not null and a.fin < current_date) then raise exception 'article indisponible'; end if;
  if a.stock is not null and a.stock <= 0 then raise exception 'rupture de stock'; end if;
  if a.limite_par_archer is not null then
    select count(*) into n from boutique_acquisitions where owner = p_owner and archer_id = p_archer and article_id = a.id and statut = 'active';
    if n >= a.limite_par_archer then raise exception 'limite atteinte'; end if;
  end if;
  insert into boutique_acquisitions(owner, archer_id, article_id, nom, prix, image, cle) values (p_owner, p_archer, a.id, a.nom, a.prix, a.image, p_cle) returning id into q;
  if a.prix > 0 then s := public.nz_mouvement(p_owner, p_archer, -a.prix, 'achat', 'Achat : ' || a.nom, q);
  else select coalesce((select solde from noisette_soldes where owner = p_owner and archer_id = p_archer), 0) into s; end if;
  if a.stock is not null then update boutique_articles set stock = stock - 1 where id = a.id; end if;
  return jsonb_build_object('acquisition', q, 'solde', s);
end $$;

revoke all on function public.nz_est_admin(text), public.nz_archer_ok(uuid, text) from public, anon;
revoke all on function public.nz_admin_etat(), public.nz_admin_badge(text, boolean, text), public.nz_admin_mouvement(text, integer, text),
  public.nz_admin_reglages(jsonb), public.nz_admin_categorie(bigint, text, integer, boolean), public.nz_admin_article(bigint, jsonb),
  public.nz_admin_annuler(bigint, text, boolean), public.nz_archer_etat(uuid, text), public.nz_archer_afficher(uuid, text, boolean),
  public.nz_archer_acheter(uuid, text, bigint, text) from public, anon;
grant execute on function public.nz_admin_etat(), public.nz_admin_badge(text, boolean, text), public.nz_admin_mouvement(text, integer, text),
  public.nz_admin_reglages(jsonb), public.nz_admin_categorie(bigint, text, integer, boolean), public.nz_admin_article(bigint, jsonb),
  public.nz_admin_annuler(bigint, text, boolean), public.nz_archer_etat(uuid, text), public.nz_archer_afficher(uuid, text, boolean),
  public.nz_archer_acheter(uuid, text, bigint, text) to authenticated;
