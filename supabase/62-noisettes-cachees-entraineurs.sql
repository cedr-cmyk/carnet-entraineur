-- Script 62 (V.1.10.175) : les noisettes restent cachees aux entraineurs tant que l'ADMIN ne les montre pas. A lancer apres le script 61.
begin;
alter table public.boutique_reglages add column if not exists gains_entraineurs boolean not null default false;

-- caches : seul un entraineur qui a lui-meme la Noisette de Platine garde les ecrans (pour les essayer)
create or replace function public.nz_carnet_ouvert(p_carnet uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select (case public.nz_mode() when 'actif' then true when 'test' then exists (select 1 from noisette_detenteurs n join docs d on d.col = 'archers' and d.id = n.archer_id and d.owner = p_carnet
    where n.owner = public.admin_uid() and n.actif) else false end)
    and (coalesce((select gains_entraineurs from boutique_reglages where owner = public.admin_uid()), false)
      or exists (select 1 from acces a join noisette_detenteurs n on n.archer_id = a.archer_id and n.owner = public.admin_uid() and n.actif where a.user_id = auth.uid() and a.owner = p_carnet)) $$;

create or replace function public.nz_admin_gains() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare o uuid := auth.uid();
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  return jsonb_build_object('mode', public.nz_mode(), 'entraineurs', coalesce((select gains_entraineurs from boutique_reglages where owner = o), false), 'depuis', (select gains_depuis from boutique_reglages where owner = o),
    'bilan', coalesce((select jsonb_object_agg(source, n) from (select source, sum(montant) n from noisette_gains where owner = o group by source) x), '{}'::jsonb),
    'campagnes', coalesce((select jsonb_agg(to_jsonb(c) - 'owner' order by c.debut desc) from noisette_campagnes c where owner = o), '[]'::jsonb),
    'propositions', coalesce((select jsonb_agg(to_jsonb(p) - 'auteur' || jsonb_build_object('nom', trim(coalesce(a.data->>'prenom', '') || ' ' || coalesce(a.data->>'nom', '')), 'club', cl.data->>'nom',
        'entraineur', (select data->>'nom' from docs where owner = p.carnet and col = 'parametres' and id = 'general'), 'peut', public.nz_peut_gagner(p.carnet, p.archer_id)) order by cl.data->>'nom', p.id)
      from noisette_propositions p join noisette_campagnes c on c.id = p.campagne_id and c.owner = o
      left join docs a on a.owner = p.carnet and a.col = 'archers' and a.id = p.archer_id left join docs cl on cl.owner = p.carnet and cl.col = 'clubs' and cl.id = p.club_id), '[]'::jsonb));
end $$;

create or replace function public.nz_admin_gains_entraineurs(p_visible boolean) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.est_admin() then raise exception 'acces refuse'; end if;
  insert into boutique_reglages(owner) values (auth.uid()) on conflict do nothing;
  update boutique_reglages set gains_entraineurs = coalesce(p_visible, false), updated_at = now() where owner = auth.uid();
end $$;
revoke all on function public.nz_admin_gains_entraineurs(boolean) from public, anon;
grant execute on function public.nz_admin_gains_entraineurs(boolean) to authenticated;
commit;
