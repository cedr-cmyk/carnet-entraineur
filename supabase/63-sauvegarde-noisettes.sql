-- Script 63 (V.1.10.177) : noisettes et boutique dans la sauvegarde de l'ADMIN, et effacement quand un archer est supprime. A lancer apres le script 62.
begin;

-- 1. Sauvegarde : toutes les lignes, table par table
create or replace function public.nz_admin_sauvegarde() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare t text; l jsonb; r jsonb := '{}';
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  foreach t in array public.nz_tables() loop
    execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t) into l;
    r := r || jsonb_build_object(t, l);
  end loop;
  return r;
end $$;

-- ordre a respecter pour remettre les lignes en place (liens entre tables)
create or replace function public.nz_tables() returns text[] language sql immutable set search_path to 'public' as $$
  select array['boutique_reglages', 'boutique_categories', 'boutique_articles', 'boutique_acquisitions', 'noisette_detenteurs', 'noisette_soldes',
    'noisette_mouvements', 'noisette_journal', 'noisette_gains', 'noisette_concours', 'noisette_campagnes', 'noisette_propositions'] $$;

-- 2. Remise en place : ajoute seulement ce qui manque, ne change jamais une ligne presente
create or replace function public.nz_admin_restaurer(p jsonb) returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare t text; l jsonb; n integer; ajout integer := 0; total integer := 0; s text;
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  if jsonb_typeof(p) is distinct from 'object' then raise exception 'sauvegarde illisible'; end if;
  foreach t in array public.nz_tables() loop
    l := p->t;
    if jsonb_typeof(l) is distinct from 'array' or jsonb_array_length(l) = 0 then continue; end if;
    select jsonb_agg(case when x ? 'owner' then x || jsonb_build_object('owner', auth.uid()) else x end) into l from jsonb_array_elements(l) x;
    execute format('insert into public.%I overriding system value select * from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', t, t) using l;
    get diagnostics n = row_count; ajout := ajout + n; total := total + jsonb_array_length(l);
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'id') then
      s := pg_get_serial_sequence('public.' || t, 'id');
      if s is not null then execute format('select setval(%L, greatest((select max(id) from public.%I), (select last_value from %s)))', s, t, s); end if;
    end if;
  end loop;
  return jsonb_build_object('ajout', ajout, 'total', total);
end $$;

-- 3. Effacement : un archer supprime depuis 15 jours perd aussi ses donnees annexes (delai garde pour une suppression par erreur ou une restauration)
create table if not exists public.noisette_a_effacer (archer_id text primary key, depuis timestamptz not null default now());
alter table public.noisette_a_effacer enable row level security;
revoke all on public.noisette_a_effacer from public, anon, authenticated;

create or replace function public.nz_menage() returns integer language plpgsql security definer set search_path to 'public' as $$
declare ids text[];
begin
  if not exists (select 1 from docs where col = 'archers') then return 0; end if;
  delete from noisette_a_effacer e where exists (select 1 from docs d where d.col = 'archers' and d.id = e.archer_id);
  insert into noisette_a_effacer(archer_id)
    select distinct x.archer_id from (select archer_id from noisette_soldes union select archer_id from noisette_detenteurs union select archer_id from noisette_mouvements union select archer_id from noisette_gains
      union select archer_id from noisette_propositions union select archer_id from noisette_journal union select archer_id from boutique_acquisitions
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
  update noisette_concours set places = places - ids where places ?| ids;
  delete from noisette_a_effacer where archer_id = any(ids);
  return cardinality(ids);
end $$;

revoke all on function public.nz_tables(), public.nz_menage(), public.nz_admin_sauvegarde(), public.nz_admin_restaurer(jsonb) from public, anon, authenticated;
grant execute on function public.nz_admin_sauvegarde(), public.nz_admin_restaurer(jsonb) to authenticated;
commit;

select cron.schedule('noisettes-menage', '20 3 * * *', 'select public.nz_menage()');
