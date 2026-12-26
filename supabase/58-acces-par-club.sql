-- 58 : l'ADMIN donne un accès « Entraîneur du club » à une adresse mail (Comptes › Entraîneurs de club).
--  • Seulement pour les clubs des carnets de Dumoulin Archery ; un entraîneur qui a son propre carnet gère lui-même les accès à ses clubs.
--  • Une personne n'est reliée qu'à un seul carnet à la fois (elle peut y avoir plusieurs clubs).
--  Peut être relancé sans risque.

-- les carnets dont l'ADMIN gère les accès : le sien et le carnet historique de Cédric
create or replace function public.admin_carnets_acces() returns setof uuid language sql stable security definer set search_path to 'public'
as $$ select public.admin_uid() union select uid from coach where uid = 'b230ad12-4f48-4465-ace4-e481d9597a03' and actif $$;

create or replace function public.admin_acces_clubs() returns jsonb language plpgsql stable security definer set search_path to 'public', 'auth'
as $$
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return jsonb_build_object(
    'clubs', coalesce((select jsonb_agg(jsonb_build_object('owner', d.owner, 'id', d.id, 'nom', d.data->>'nom') order by d.data->>'nom')
      from docs d where d.col = 'clubs' and d.owner in (select public.admin_carnets_acces())), '[]'::jsonb),
    'acces', coalesce((select jsonb_agg(jsonb_build_object('owner', e.owner, 'email', e.email, 'nom', e.nom, 'actif', e.actif, 'clubs', coalesce(e.droits->'clubs', '[]'::jsonb),
        'compte', exists (select 1 from auth.users u where lower(u.email) = e.email), 'relie', e.uid is not null,
        'vuLe', (extract(epoch from e.vu_le) * 1000)::bigint) order by e.nom, e.email)
      from encadrants e where e.droits->>'role' = 'entraineur' and e.owner in (select public.admin_carnets_acces())), '[]'::jsonb));
end $$;

-- p_ancien : adresse actuelle de l'accès à modifier ; null pour un nouvel accès
create or replace function public.admin_acces_club_enregistrer(p_owner uuid, p_email text, p_nom text, p_clubs jsonb, p_actif boolean, p_ancien text default null)
 returns void language plpgsql security definer set search_path to 'public', 'auth'
as $$
declare m text := lower(trim(coalesce(p_email, ''))); v_nom text := left(trim(coalesce(p_nom, '')), 80); v_droits jsonb; v_clubs text;
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if p_owner is null or p_owner not in (select public.admin_carnets_acces()) then raise exception 'ce carnet gère lui-même ses accès'; end if;
  if m !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(m) > 200 then raise exception 'adresse mail invalide'; end if;
  if v_nom = '' then raise exception 'indique le nom de la personne'; end if;
  if jsonb_typeof(p_clubs) is distinct from 'array' or jsonb_array_length(p_clubs) = 0 then raise exception 'choisis au moins un club'; end if;
  if exists (select 1 from jsonb_array_elements_text(p_clubs) c where not exists (select 1 from docs d where d.owner = p_owner and d.col = 'clubs' and d.id = c)) then
    raise exception 'les clubs choisis doivent être dans le même carnet'; end if;
  if exists (select 1 from coach c join auth.users u on u.id = c.uid where lower(u.email) = m) then
    raise exception 'cette adresse a déjà son propre carnet d''entraîneur : un accès à un club n''y aurait pas d''effet'; end if;
  if exists (select 1 from encadrants where email = m and actif and owner <> p_owner) then
    raise exception 'cette adresse a déjà un accès dans un autre carnet : retire-le d''abord'; end if;
  if m is distinct from p_ancien and exists (select 1 from encadrants where owner = p_owner and email = m) then
    raise exception 'cette adresse a déjà un accès dans ce carnet'; end if;
  v_droits := jsonb_build_object('role', 'entraineur', 'clubs', p_clubs, 'seances', 'noter', 'archers', 'modifier', 'concours', 'gerer', 'materiel', 'gerer');
  if p_ancien is null then
    insert into encadrants (owner, email, nom, droits, actif) values (p_owner, m, v_nom, v_droits, coalesce(p_actif, true));
  else
    update encadrants set nom = v_nom, droits = v_droits, actif = coalesce(p_actif, true), email = m, uid = case when email = m then uid end
      where owner = p_owner and email = p_ancien and droits->>'role' = 'entraineur';
    if not found then raise exception 'accès introuvable : actualise la page'; end if;
  end if;
  select string_agg(d.data->>'nom', ', ' order by d.data->>'nom') into v_clubs from docs d where d.owner = p_owner and d.col = 'clubs' and p_clubs ? d.id;
  insert into admin_journal (admin, action, cible) values (auth.uid(), case when p_ancien is null then 'accès club donné' when coalesce(p_actif, true) then 'accès club modifié' else 'accès club suspendu' end, m || ' (' || v_clubs || ')');
end $$;

create or replace function public.admin_acces_club_retirer(p_owner uuid, p_email text) returns void language plpgsql security definer set search_path to 'public'
as $$
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  delete from encadrants where owner = p_owner and email = p_email and droits->>'role' = 'entraineur' and owner in (select public.admin_carnets_acces());
  if not found then raise exception 'accès introuvable : actualise la page'; end if;
  insert into admin_journal (admin, action, cible) values (auth.uid(), 'accès club retiré', p_email);
end $$;

-- Comptes : même fonction que le script 41, avec le rôle de chaque accès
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
        'encadrant', coalesce((select jsonb_agg(jsonb_build_object('carnet', public.nom_carnet(e.owner), 'nom', e.nom, 'actif', e.actif, 'role', coalesce(e.droits->>'role', ''),
                         'clubs', public.noms_clubs(e.owner, e.droits->'clubs'))) from encadrants e where e.uid = u.id), '[]'::jsonb)) o
      from (select * from auth.users order by created_at desc limit 1000) u) x), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('action', j.action, 'cible', j.cible, 'le', (extract(epoch from j.le) * 1000)::bigint) order by j.id desc)
      from (select * from admin_journal order by id desc limit 30) j), '[]'::jsonb));
end $$;

revoke all on function public.admin_carnets_acces() from public, anon, authenticated;
revoke all on function public.admin_acces_clubs(), public.admin_acces_club_enregistrer(uuid, text, text, jsonb, boolean, text), public.admin_acces_club_retirer(uuid, text), public.admin_comptes() from public, anon;
grant execute on function public.admin_acces_clubs(), public.admin_acces_club_enregistrer(uuid, text, text, jsonb, boolean, text), public.admin_acces_club_retirer(uuid, text), public.admin_comptes() to authenticated;
