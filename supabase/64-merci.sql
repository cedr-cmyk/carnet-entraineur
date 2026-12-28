-- Script 64 (V.1.10.178) : mots de merci ecrits dans l'ADMIN et page « Merci » des contributeurs. A lancer apres le script 63.
begin;
create table if not exists public.merci (owner uuid not null, carnet uuid not null, archer_id text not null, texte text not null default '', ecrit_le timestamptz, lu_le timestamptz,
  accord_le timestamptz, affiche boolean not null default false, primary key (owner, carnet, archer_id));
alter table public.merci enable row level security;
revoke all on public.merci from public, anon, authenticated;

-- niveau du badge : 0 aucun, 1 testeur, 2 contributeur, 3 partenaire
create or replace function public.merci_niveau(p_carnet uuid, p_archer text) returns integer language sql stable security definer set search_path to 'public' as $$
  select coalesce((select case when b->'partenaire' = 'true'::jsonb then 3 when b->'contributeur' = 'true'::jsonb then 2 when b->'testeur' = 'true'::jsonb then 1 else 0 end
    from (select data->'espace'->'badges' b from docs where owner = p_carnet and col = 'archers' and id = p_archer) x), 0) $$;

-- l'archer : son mot, et les prenoms (accord de l'archer ET de Cedric) s'il est contributeur ou partenaire
create or replace function public.merci_archer(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare m merci; n integer;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  n := merci_niveau(p_owner, p_archer);
  if n = 0 then return '{}'::jsonb; end if;
  select * into m from merci where owner = admin_uid() and carnet = p_owner and archer_id = p_archer;
  return jsonb_build_object('mot', nullif(coalesce(m.texte, ''), ''), 'le', m.ecrit_le, 'lu', m.lu_le is not null, 'accord', m.accord_le is not null,
    'liste', case when n < 2 then '[]'::jsonb else coalesce((select jsonb_agg(jsonb_build_object('prenom', x.prenom, 'niveau', x.niv) order by x.prenom) from (
      select trim(d.data->>'prenom') prenom, merci_niveau(q.carnet, q.archer_id) niv from merci q join docs d on d.owner = q.carnet and d.col = 'archers' and d.id = q.archer_id
      where q.owner = admin_uid() and q.accord_le is not null and q.affiche and coalesce(d.data->>'demo', 'false') <> 'true' and coalesce(d.data->>'actif', 'true') <> 'false') x
      where x.niv >= 2 and coalesce(x.prenom, '') <> ''), '[]'::jsonb) end);
end $$;

create or replace function public.merci_archer_maj(p_owner uuid, p_archer text, p_lu boolean, p_accord boolean) returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if p_lu then update merci set lu_le = coalesce(lu_le, now()) where owner = admin_uid() and carnet = p_owner and archer_id = p_archer; end if;
  if p_accord is not null then
    if p_accord and merci_niveau(p_owner, p_archer) < 2 then raise exception 'reserve aux contributeurs'; end if;
    insert into merci(owner, carnet, archer_id, accord_le) values (admin_uid(), p_owner, p_archer, case when p_accord then now() end)
      on conflict (owner, carnet, archer_id) do update set accord_le = excluded.accord_le, affiche = merci.affiche and p_accord;
  end if;
  return true;
end $$;

create or replace function public.merci_admin() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not est_admin() then raise exception 'acces refuse'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('carnet', carnet, 'archer_id', archer_id, 'texte', texte, 'ecrit_le', ecrit_le, 'lu_le', lu_le, 'accord_le', accord_le, 'affiche', affiche)) from merci where owner = auth.uid()), '[]'::jsonb);
end $$;

create or replace function public.merci_admin_maj(p_carnet uuid, p_archer text, p_texte text, p_affiche boolean) returns boolean language plpgsql security definer set search_path to 'public' as $$
declare t text := trim(coalesce(p_texte, '')); c uuid := coalesce(p_carnet, auth.uid());
begin
  if not est_admin() then raise exception 'acces refuse'; end if;
  if length(t) > 600 then raise exception 'texte trop long'; end if;
  if not exists (select 1 from docs where owner = c and col = 'archers' and id = p_archer) then raise exception 'archer introuvable'; end if;
  insert into merci(owner, carnet, archer_id, texte, ecrit_le) values (auth.uid(), c, p_archer, t, case when t <> '' then now() end)
    on conflict (owner, carnet, archer_id) do update set texte = excluded.texte,
      ecrit_le = case when merci.texte = excluded.texte then merci.ecrit_le else excluded.ecrit_le end, lu_le = case when merci.texte = excluded.texte then merci.lu_le end,
      affiche = coalesce(p_affiche, false) and merci.accord_le is not null;
  return true;
end $$;

-- sauvegarde de l'ADMIN et effacement avec l'archer supprime (script 63), avec la nouvelle table
create or replace function public.nz_tables() returns text[] language sql immutable set search_path to 'public' as $$
  select array['boutique_reglages', 'boutique_categories', 'boutique_articles', 'boutique_acquisitions', 'noisette_detenteurs', 'noisette_soldes',
    'noisette_mouvements', 'noisette_journal', 'noisette_gains', 'noisette_concours', 'noisette_campagnes', 'noisette_propositions', 'merci'] $$;

create or replace function public.nz_menage() returns integer language plpgsql security definer set search_path to 'public' as $$
declare ids text[];
begin
  if not exists (select 1 from docs where col = 'archers') then return 0; end if;
  delete from noisette_a_effacer e where exists (select 1 from docs d where d.col = 'archers' and d.id = e.archer_id);
  insert into noisette_a_effacer(archer_id)
    select distinct x.archer_id from (select archer_id from noisette_soldes union select archer_id from noisette_detenteurs union select archer_id from noisette_mouvements union select archer_id from noisette_gains
      union select archer_id from noisette_propositions union select archer_id from noisette_journal union select archer_id from boutique_acquisitions union select archer_id from merci
      union select jsonb_object_keys(places) from noisette_concours where jsonb_typeof(places) = 'object') x
    where x.archer_id is not null and x.archer_id <> '' and not exists (select 1 from docs d where d.col = 'archers' and d.id = x.archer_id) on conflict do nothing;
  select array_agg(archer_id) into ids from noisette_a_effacer where depuis < now() - interval '15 days';
  if ids is null then return 0; end if;
  delete from noisette_mouvements where archer_id = any(ids);
  delete from boutique_acquisitions where archer_id = any(ids);
  delete from noisette_gains where archer_id = any(ids);
  delete from noisette_propositions where archer_id = any(ids);
  delete from noisette_journal where archer_id = any(ids);
  delete from noisette_detenteurs where archer_id = any(ids);
  delete from noisette_soldes where archer_id = any(ids);
  delete from merci where archer_id = any(ids);
  update noisette_concours set places = places - ids where places ?| ids;
  delete from noisette_a_effacer where archer_id = any(ids);
  return cardinality(ids);
end $$;

revoke all on function public.merci_niveau(uuid, text), public.merci_archer(uuid, text), public.merci_archer_maj(uuid, text, boolean, boolean), public.merci_admin(), public.merci_admin_maj(uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.merci_archer(uuid, text), public.merci_archer_maj(uuid, text, boolean, boolean), public.merci_admin(), public.merci_admin_maj(uuid, text, text, boolean) to authenticated;
commit;
