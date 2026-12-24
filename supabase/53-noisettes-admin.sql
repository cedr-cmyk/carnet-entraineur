-- 53 : Noisette de Platine dans l'ADMIN séparée
--  Depuis la bascule (script 50), les détenteurs et les soldes étaient restés dans le carnet gmail : l'ADMIN ne les voyait plus.
--  Tout (détenteurs, soldes, opérations, boutique) est maintenant rangé chez le compte administrateur, pour les archers de tous les carnets.
--  Peut être relancé sans risque.

-- 1. ce qui existe passe chez l'administrateur
do $$
declare a uuid := public.admin_uid();
begin
  if a is null then raise exception 'pas de compte administrateur'; end if;
  update noisette_detenteurs set owner = a where owner <> a;
  update noisette_soldes set owner = a where owner <> a;
  update noisette_mouvements set owner = a where owner <> a;
  update noisette_journal set owner = a where owner <> a;
  update boutique_categories set owner = a where owner <> a;
  update boutique_articles set owner = a where owner <> a;
  update boutique_acquisitions set owner = a where owner <> a;
end $$;

-- 2. seul l'administrateur attribue et crédite, pour tout archer qui a l'appli (ou de son propre carnet)
create or replace function public.nz_est_admin(p_archer text) returns boolean language sql stable security definer set search_path = public as $$
  select public.est_admin() and (
    exists (select 1 from docs where owner = auth.uid() and col = 'archers' and id = p_archer)
    or exists (select 1 from acces a join coach c on c.uid = a.owner and c.actif where a.archer_id = p_archer))
$$;

-- 3. côté archer : accès vérifié dans son carnet, puis lecture chez l'administrateur
create or replace function public.nz_archer_etat(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d noisette_detenteurs; r boutique_reglages;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  p_owner := public.admin_uid();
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
  p_owner := public.admin_uid();
  update noisette_detenteurs set visible = p_visible where owner = p_owner and archer_id = p_archer and actif;
  if found then insert into noisette_journal(owner, archer_id, action, auteur) values (p_owner, p_archer, case when p_visible then 'affichage' else 'masquage' end, auth.uid()); end if;
end $$;

create or replace function public.nz_archer_acheter(p_owner uuid, p_archer text, p_article bigint, p_cle text) returns jsonb language plpgsql security definer set search_path = public as $$
declare a boutique_articles; q bigint; n integer; s integer; actif boolean; ouverte boolean;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  p_owner := public.admin_uid();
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
