-- 44 · Saisons ouvertes par l'administrateur + profils fictifs réservés à l'administrateur (V.1.10.99)
-- 1. Les saisons : l'administrateur les ouvre une par une, elles valent pour tous les carnets
create table if not exists public.saisons (
  lib text primary key check (lib ~ '^\d{4}-\d{4}$' and split_part(lib, '-', 2)::int = split_part(lib, '-', 1)::int + 1),
  ouverte_le timestamptz not null default now()
);
alter table public.saisons enable row level security;
drop policy if exists saisons_lecture on public.saisons;
create policy saisons_lecture on public.saisons for select to authenticated using (true);

-- les saisons déjà utilisées dans les carnets, et la saison en cours, sont ouvertes d'office
insert into public.saisons (lib)
select distinct s from (
  select jsonb_array_elements_text(case when jsonb_typeof(data->'saisonsLicence') = 'array' then data->'saisonsLicence' else '[]'::jsonb end) s from public.docs where col = 'archers'
  union select (extract(year from now())::int - case when extract(month from now()) >= 9 then 0 else 1 end)::text || '-' ||
               (extract(year from now())::int + case when extract(month from now()) >= 9 then 1 else 0 end)::text
) x where s ~ '^\d{4}-\d{4}$' and split_part(s, '-', 2)::int = split_part(s, '-', 1)::int + 1
on conflict do nothing;

create or replace function public.saisons_liste()
returns jsonb language sql stable security definer set search_path = public
as $$ select coalesce(jsonb_agg(lib order by lib), '[]'::jsonb) from saisons $$;

create or replace function public.admin_saison_ouvrir(p_lib text)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if p_lib !~ '^\d{4}-\d{4}$' or split_part(p_lib, '-', 2)::int <> split_part(p_lib, '-', 1)::int + 1 then raise exception 'saison invalide'; end if;
  insert into saisons (lib) values (p_lib) on conflict do nothing;
  return saisons_liste();
end $$;

-- on ne peut refermer que la dernière saison, et seulement si aucun archer n'y est licencié
create or replace function public.admin_saison_fermer(p_lib text)
returns jsonb language plpgsql security definer set search_path = public
as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  if p_lib <> (select max(lib) from saisons) then raise exception 'seule la derniere saison peut etre refermee'; end if;
  if exists (select 1 from docs where col = 'archers' and data->'saisonsLicence' ? p_lib) then raise exception 'saison deja utilisee'; end if;
  delete from saisons where lib = p_lib;
  return saisons_liste();
end $$;

grant execute on function public.saisons_liste() to authenticated;
grant execute on function public.admin_saison_ouvrir(text) to authenticated;
grant execute on function public.admin_saison_fermer(text) to authenticated;

-- 2. Profils fictifs : seul l'administrateur peut cocher ou décocher « démo » sur un archer
create or replace function public.garde_profil_fictif()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if new.col <> 'archers' or est_admin() then return new; end if;
  if tg_op = 'INSERT' then
    if new.data ? 'demo' then new.data := new.data - 'demo'; end if;
  elsif coalesce(new.data->'demo', 'false'::jsonb) is distinct from coalesce(old.data->'demo', 'false'::jsonb) then
    new.data := case when old.data ? 'demo' then jsonb_set(new.data, '{demo}', old.data->'demo') else new.data - 'demo' end;
  end if;
  return new;
end $$;
drop trigger if exists garde_profil_fictif on public.docs;
create trigger garde_profil_fictif before insert or update on public.docs for each row execute function public.garde_profil_fictif();
