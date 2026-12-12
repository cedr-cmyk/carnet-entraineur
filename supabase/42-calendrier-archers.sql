-- V.1.10.96 · Script 42 : les archers voient le calendrier des concours de leur fédération
-- L'espace archer ne montrait que les concours où l'archer est inscrit.
-- Cette fonction donne en plus les concours à venir (d'ici 12 mois) où il n'est pas inscrit :
--   * de sa fédération (concours sans fédération, ou archer sans fédération : visibles) ;
--   * de ses clubs (concours sans club : visibles).
-- Lecture seule ; mêmes droits que l'espace archer (table acces).

create or replace function public.archer_calendrier(p_owner uuid, p_archer text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare ar jsonb; feds jsonb; clubs jsonb;
  jour text := to_char(current_date, 'YYYY-MM-DD');
  fin text := to_char(current_date + 365, 'YYYY-MM-DD');
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then
    raise exception 'acces refuse';
  end if;
  select data into ar from docs where owner = p_owner and col = 'archers' and id = p_archer;
  feds := case when jsonb_typeof(ar->'federations') = 'array' then ar->'federations' else '[]'::jsonb end;
  clubs := case when jsonb_typeof(ar->'clubIds') = 'array' then ar->'clubIds' else '[]'::jsonb end;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', id, 'nom', data->>'nom', 'lieu', data->>'lieu', 'date', data->>'date',
        'dateFin', data->>'dateFin', 'types', data->'types', 'niveau', data->>'niveau', 'federation', data->>'federation')
      order by data->>'date')
    from docs
    where owner = p_owner and col = 'concours'
      and coalesce(nullif(data->>'dateFin', ''), data->>'date') >= jour
      and data->>'date' <= fin
      and jsonb_typeof(data->'resultats'->p_archer) is distinct from 'object'
      and (coalesce(data->>'federation', '') = '' or jsonb_array_length(feds) = 0 or feds ? (data->>'federation'))
      and (jsonb_typeof(data->'clubIds') is distinct from 'array' or jsonb_array_length(data->'clubIds') = 0
        or exists (select 1 from jsonb_array_elements_text(data->'clubIds') x where clubs ? x))
  ), '[]'::jsonb);
end $$;

revoke all on function public.archer_calendrier(uuid, text) from public, anon;
grant execute on function public.archer_calendrier(uuid, text) to authenticated;
