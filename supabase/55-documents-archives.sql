-- 55 : l'archer peut archiver un document qu'il a lu (V.1.10.154)
--  Rangé dans le carnet de son entraîneur (collection docsLus, une ligne par archer) : { docs: { <id du document>: <version lue> } }.
--  Si le document est mis à jour, il revient tout seul dans la liste (la version n'est plus la même).
--  Peut être relancé sans risque.
create or replace function public.archer_docs_archives(p_owner uuid, p_archer text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  return coalesce((select data->'docs' from docs where owner = p_owner and col = 'docsLus' and id = p_archer), '{}'::jsonb);
end $$;

create or replace function public.archer_doc_archiver(p_owner uuid, p_archer text, p_doc text, p_version text, p_archive boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  if not exists (select 1 from acces where user_id = auth.uid() and owner = p_owner and archer_id = p_archer) then raise exception 'acces refuse'; end if;
  if coalesce(p_doc, '') = '' or length(p_doc) > 60 or length(coalesce(p_version, '')) > 100 then raise exception 'document invalide'; end if;
  insert into docs (owner, col, id, data) values (p_owner, 'docsLus', p_archer, jsonb_build_object('archerId', p_archer, 'docs', '{}'::jsonb)) on conflict (owner, col, id) do nothing;
  select coalesce(data->'docs', '{}'::jsonb) into d from docs where owner = p_owner and col = 'docsLus' and id = p_archer for update;
  if p_archive then
    if not exists (select 1 from docs where col = 'documents' and id = p_doc and owner in (p_owner, public.admin_uid())) then raise exception 'document introuvable'; end if;
    d := d || jsonb_build_object(p_doc, coalesce(p_version, ''));
  else d := d - p_doc; end if;
  update docs set data = jsonb_build_object('archerId', p_archer, 'docs', d), updated_at = now() where owner = p_owner and col = 'docsLus' and id = p_archer;
  return d;
end $$;

revoke all on function public.archer_docs_archives(uuid, text), public.archer_doc_archiver(uuid, text, text, text, boolean) from public, anon;
grant execute on function public.archer_docs_archives(uuid, text), public.archer_doc_archiver(uuid, text, text, text, boolean) to authenticated;
