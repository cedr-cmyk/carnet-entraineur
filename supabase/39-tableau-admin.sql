-- =====================================================================
-- 39-tableau-admin.sql  ·  Carnet d'entraînement V.1.10.84 (essai)
-- Tableau de bord administrateur : place prise par chaque espace entraîneur
-- (fichiers) et taille de la base, pour surveiller les limites de Supabase.
-- Lecture seule, réservé à l'administrateur. Peut être relancé sans risque.
-- =====================================================================

create or replace function public.admin_stockage()
returns jsonb language plpgsql stable security definer set search_path = public, storage
as $$
begin
  if not public.est_admin() then raise exception 'reserve a l''administrateur'; end if;
  return jsonb_build_object(
    'base', pg_database_size(current_database()),
    'fichiers', coalesce((select jsonb_object_agg(x.dossier, jsonb_build_object('n', x.n, 'octets', x.octets))
      from (select split_part(o.name, '/', 1) dossier, count(*) n, coalesce(sum((o.metadata->>'size')::bigint), 0) octets
              from storage.objects o where o.bucket_id = 'fichiers' group by 1) x), '{}'::jsonb),
    'docs', coalesce((select jsonb_object_agg(owner::text, n) from (select owner, count(*) n from public.docs group by owner) d), '{}'::jsonb));
end $$;

revoke all on function public.admin_stockage() from public, anon;
grant execute on function public.admin_stockage() to authenticated;
