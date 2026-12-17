-- V.1.10.113 : « Infos Dumoulin Archery » — des infos écrites dans l'appli ADMIN, pour tout le monde,
-- les archers, les entraîneurs, une fédération, un club, un archer ou un entraîneur.
-- Elles sont rangées dans les données de l'administrateur (docs, col = 'infosAdmin') :
--   data = { titre, texte, important, publieLe 'AAAA-MM-JJ', jusquau 'AAAA-MM-JJ' | '', cibles: [ { t, v, o } ] }
--   t = 'tous' | 'archers' | 'entraineurs' | 'fede' (v = FFTA…) | 'club' (o = carnet, v = club) | 'archer' (o = carnet, v = archer) | 'coach' (v = uid)
-- Chacun ne reçoit que les infos qui le visent, jamais la liste des cibles.

create or replace function public.info_admin_active(d jsonb)
returns boolean language sql immutable
as $$ select coalesce(nullif(d->>'publieLe', ''), '0000') <= to_char(current_date, 'YYYY-MM-DD')
          and (coalesce(d->>'jusquau', '') = '' or d->>'jusquau' >= to_char(current_date, 'YYYY-MM-DD')) $$;

-- pour un archer (même vérification d'accès que les autres fonctions de l'espace archer)
create or replace function public.archer_infos_admin(p_owner uuid, p_archer text)
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare ar jsonb; feds jsonb; clubs jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then
    raise exception 'acces refuse';
  end if;
  select data into ar from docs where owner = p_owner and col = 'archers' and id = p_archer;
  feds := case when jsonb_typeof(ar->'federations') = 'array' then ar->'federations' else '[]'::jsonb end;
  clubs := case when jsonb_typeof(ar->'clubIds') = 'array' then ar->'clubIds' else '[]'::jsonb end;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'titre', d.data->>'titre', 'texte', d.data->>'texte', 'important', coalesce((d.data->>'important')::boolean, false),
        'date', coalesce(nullif(d.data->>'publieLe', ''), to_char(to_timestamp(coalesce((d.data->>'createdAt')::bigint, 0) / 1000), 'YYYY-MM-DD')))
      order by coalesce(nullif(d.data->>'publieLe', ''), '') desc)
    from docs d
    where d.col = 'infosAdmin' and d.owner in (select uid from coach where actif and admin)
      and public.info_admin_active(d.data)
      and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(d.data->'cibles') = 'array' then d.data->'cibles' else '[]'::jsonb end) c
        where c->>'t' in ('tous', 'archers')
           or (c->>'t' = 'fede' and feds ? (c->>'v'))
           or (c->>'t' = 'club' and c->>'o' = p_owner::text and clubs ? (c->>'v'))
           or (c->>'t' = 'archer' and c->>'o' = p_owner::text and c->>'v' = p_archer))
  ), '[]'::jsonb);
end $$;

-- pour un entraîneur : les infos pour tout le monde, pour les entraîneurs, pour lui,
-- et celles qui visent ses clubs, ses archers ou les fédérations de ses clubs (pour qu'il sache ce que voient ses archers)
create or replace function public.entraineur_infos_admin()
returns jsonb
language plpgsql
stable security definer
set search_path to 'public'
as $$
declare me uuid := auth.uid(); feds jsonb;
begin
  if me is null then raise exception 'acces refuse'; end if;
  select coalesce(jsonb_agg(distinct f), '[]'::jsonb) into feds
    from docs, jsonb_array_elements_text(case when jsonb_typeof(data->'federations') = 'array' then data->'federations' else '[]'::jsonb end) f
    where owner = me and col = 'clubs';
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'titre', d.data->>'titre', 'texte', d.data->>'texte', 'important', coalesce((d.data->>'important')::boolean, false),
        'date', coalesce(nullif(d.data->>'publieLe', ''), to_char(to_timestamp(coalesce((d.data->>'createdAt')::bigint, 0) / 1000), 'YYYY-MM-DD')),
        'pourMoi', exists (select 1 from jsonb_array_elements(d.data->'cibles') c where c->>'t' in ('tous', 'entraineurs') or (c->>'t' = 'coach' and c->>'v' = me::text)))
      order by coalesce(nullif(d.data->>'publieLe', ''), '') desc)
    from docs d
    where d.col = 'infosAdmin' and d.owner in (select uid from coach where actif and admin)
      and public.info_admin_active(d.data)
      and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(d.data->'cibles') = 'array' then d.data->'cibles' else '[]'::jsonb end) c
        where c->>'t' in ('tous', 'entraineurs', 'archers')
           or (c->>'t' = 'coach' and c->>'v' = me::text)
           or (c->>'t' = 'fede' and feds ? (c->>'v'))
           or (c->>'t' in ('club', 'archer') and c->>'o' = me::text))
  ), '[]'::jsonb);
end $$;

revoke all on function public.archer_infos_admin(uuid, text), public.entraineur_infos_admin() from public, anon;
grant execute on function public.archer_infos_admin(uuid, text), public.entraineur_infos_admin() to authenticated;
