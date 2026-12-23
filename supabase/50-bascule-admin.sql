-- 50 : bascule — l'appli ADMIN passe sur le compte dumoulin-archery@caramail.fr (V.1.10.142)
-- À lancer UNE fois, après le script 49. Le carnet animation.tir.a.larc@gmail.com redevient un carnet d'entraîneur comme les autres.
-- Ce qui part chez Dumoulin Archery : les animations (avec le prénom, le nom et le club de leurs participants), les infos Dumoulin Archery,
-- les stages, la liaison Canva, et les réglages de l'ADMIN (jeux, code des points, modèles d'infos, thèmes).
-- Rien n'est effacé : les archers, clubs, séances, documents et concours du carnet gmail restent dans le carnet gmail.
do $$
declare a uuid; c uuid := 'b230ad12-4f48-4465-ace4-e481d9597a03';
begin
  select id into a from auth.users where lower(email) = 'dumoulin-archery@caramail.fr';
  if a is null then raise exception 'Le compte dumoulin-archery@caramail.fr n''existe pas encore'; end if;
  if exists (select 1 from coach where uid = a and admin) then raise exception 'Déjà fait : dumoulin-archery est déjà administrateur'; end if;

  -- 1. dumoulin-archery devient l'administrateur, le carnet gmail un carnet ordinaire
  insert into coach (uid, actif, admin, nom) values (a, true, true, 'Dumoulin Archery')
    on conflict (uid) do update set actif = true, admin = true, nom = case when coach.nom = '' then 'Dumoulin Archery' else coach.nom end;
  update coach set admin = false where uid = c;

  -- 2. animations : chaque participant du carnet gmail est gardé avec son carnet, son prénom, son nom et son club
  update docs d set data = jsonb_set(d.data, '{ext}', coalesce(d.data->'ext', '{}'::jsonb) || (
      select coalesce(jsonb_object_agg(r.id, jsonb_build_object('o', c, 'p', coalesce(r.data->>'prenom', ''), 'n', coalesce(r.data->>'nom', ''),
        'c', coalesce((select k.data->>'nom' from docs k where k.owner = c and k.col = 'clubs' and k.id = r.data->'clubIds'->>0), ''))), '{}'::jsonb)
      from docs r where r.owner = c and r.col = 'archers' and coalesce(d.data->'participants', '[]'::jsonb) ? r.id)), updated_at = now()
    where d.owner = c and d.col = 'animations';

  -- 3. ce qui est à Dumoulin Archery déménage
  update docs set owner = a, updated_at = now() where owner = c and col in ('animations', 'infosAdmin', 'stages');
  insert into docs (owner, col, id, data)
    select a, 'parametres', 'general', jsonb_strip_nulls(jsonb_build_object('nom', 'Dumoulin Archery', 'animJeux', data->'animJeux', 'animCode', data->'animCode',
      'infoModeles', data->'infoModeles', 'fetes', data->'fetes', 'fetesArchers', data->'fetesArchers', 'fetesMessage', data->'fetesMessage', 'fetesAnim', data->'fetesAnim'))
    from docs where owner = c and col = 'parametres' and id = 'general'
    on conflict (owner, col, id) do nothing;
  insert into docs (owner, col, id, data) values (a, 'parametres', 'general', '{"nom": "Dumoulin Archery"}'::jsonb) on conflict (owner, col, id) do nothing;
  update canva_lien set owner = a where owner = c and not exists (select 1 from canva_lien where owner = a);

  raise notice 'Bascule faite : ADMIN sur dumoulin-archery@caramail.fr';
end $$;
