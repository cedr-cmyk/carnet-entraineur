-- 48 : maintenance — qui travaille dessus et sur quoi (V.1.10.140)
-- Quand l'administrateur met l'appli en maintenance, il note qui travaille dessus (Claude, Claude Code, Cédric…) et sur quoi.
-- Les archers voient toujours le même écran de maintenance ; « qui » et « travail » ne sont renvoyés qu'à l'administrateur.
alter table maintenance add column if not exists qui text;
alter table maintenance add column if not exists travail text;

drop function if exists public.basculer_maintenance(boolean);
create or replace function public.basculer_maintenance(p_actif boolean, p_qui text default null, p_travail text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not est_admin() then raise exception 'reserve a l''administrateur'; end if;
  insert into maintenance (id, actif, depuis, maj, qui, travail)
    values (1, p_actif, case when p_actif then now() end, now(), case when p_actif then nullif(trim(coalesce(p_qui, '')), '') end, case when p_actif then nullif(trim(coalesce(p_travail, '')), '') end)
    on conflict (id) do update set actif = excluded.actif, depuis = excluded.depuis, maj = now(), qui = excluded.qui, travail = excluded.travail;
  return etat_maintenance();
end $$;

create or replace function public.etat_maintenance()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('actif', actif, 'depuis', depuis)
      || case when est_admin() then jsonb_build_object('qui', qui, 'travail', travail) else '{}'::jsonb end
    from maintenance where id = 1), '{"actif": false}'::jsonb)
$$;

revoke all on function public.basculer_maintenance(boolean, text, text) from public, anon;
grant execute on function public.basculer_maintenance(boolean, text, text) to authenticated;
grant execute on function public.etat_maintenance() to authenticated;
