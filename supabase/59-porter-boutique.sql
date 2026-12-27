-- Script 59 (V.1.10.167) : porter les avatars et les cadres achetés à la boutique des noisettes.
-- Rangé dans la fiche de l'archer : tenue = { avatar, cadre }. L'avatar habituel n'est pas touché.
-- Peut être relancé sans risque.

create or replace function public.nz_archer_porter(p_owner uuid, p_archer text, p_type text, p_acquisition bigint)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare m text[]; t jsonb;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  if p_type is null or p_type not in ('avatar', 'cadre') then raise exception 'type invalide'; end if;
  if p_acquisition is not null then
    if not exists (select 1 from noisette_detenteurs where owner = public.admin_uid() and archer_id = p_archer and actif) then raise exception 'reserve a la noisette de platine'; end if;
    select regexp_match(q.image, '/boutique/(avatar|cadre)-([a-z]{2,20})[.]svg$') into m from boutique_acquisitions q
      where q.id = p_acquisition and q.owner = public.admin_uid() and q.archer_id = p_archer and q.statut = 'active';
    if m is null or m[1] <> p_type then raise exception 'article non portable'; end if;
  end if;
  update docs set data = data || jsonb_build_object('tenue',
      (case when jsonb_typeof(data->'tenue') = 'object' then data->'tenue' else '{}'::jsonb end) || jsonb_build_object(p_type, m[2])), updated_at = now()
    where owner = p_owner and col = 'archers' and id = p_archer returning data->'tenue' into t;
  return t;
end $$;
revoke all on function public.nz_archer_porter(uuid, text, text, bigint) from public, anon;
grant execute on function public.nz_archer_porter(uuid, text, text, bigint) to authenticated;

-- achat annulé dans l'ADMIN : l'archer ne porte plus l'article
create or replace function public.nz_tenue_annulee() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare m text[] := regexp_match(new.image, '/boutique/(avatar|cadre)-([a-z]{2,20})[.]svg$');
begin
  if m is not null and not exists (select 1 from boutique_acquisitions q where q.owner = new.owner and q.archer_id = new.archer_id and q.image = new.image and q.statut = 'active') then
    update docs set data = jsonb_set(data, array['tenue', m[1]], 'null'::jsonb), updated_at = now()
      where col = 'archers' and id = new.archer_id and data->'tenue'->>m[1] = m[2];
  end if;
  return null;
end $$;
revoke all on function public.nz_tenue_annulee() from public, anon, authenticated;
drop trigger if exists nz_tenue_annulee on public.boutique_acquisitions;
create trigger nz_tenue_annulee after update of statut on public.boutique_acquisitions
  for each row when (old.statut = 'active' and new.statut <> 'active') execute function public.nz_tenue_annulee();

-- l'espace de l'archer reçoit aussi ce qu'il porte
create or replace function public.nz_archer_etat(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d noisette_detenteurs; r boutique_reglages; tenue jsonb;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  select data->'tenue' into tenue from docs where owner = p_owner and col = 'archers' and id = p_archer;
  p_owner := public.admin_uid();
  select * into d from noisette_detenteurs where owner = p_owner and archer_id = p_archer;
  if d.archer_id is null or not d.actif then return jsonb_build_object('actif', false, 'tenue', tenue); end if;
  select * into r from boutique_reglages where owner = p_owner;
  return jsonb_build_object(
    'actif', true, 'tenue', tenue, 'visible', d.visible, 'attribue_le', d.attribue_le,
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
