-- Script 61 (V.1.10.174) : les noisettes s'allument pour tous le 1er janvier 2027.
-- Les archers sans la Noisette de Platine cumulent sans rien voir. A lancer apres le script 60.
begin;

create or replace function public.nz_archer_etat(p_owner uuid, p_archer text) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare e jsonb; o uuid := public.admin_uid(); peut boolean; c noisette_campagnes; p noisette_propositions;
begin
  if not public.nz_archer_ok(p_owner, p_archer) then raise exception 'acces refuse'; end if;
  e := public.nz_archer_etat_boutique(p_owner, p_archer);
  -- sans la Noisette de Platine : les noisettes s'additionnent, mais rien n'est renvoye (ni solde, ni historique, ni campagne)
  if (e->>'actif')::boolean is not true then return e; end if;
  peut := public.nz_peut_gagner(p_owner, p_archer);
  e := e || jsonb_build_object('gains', peut);
  if not peut then return e; end if;
  select * into c from noisette_campagnes where owner = o and ((remise_le is null and public.nz_jour() between debut and fin) or remise_le > now() - interval '60 days') order by debut desc limit 1;
  if c.id is null then return e; end if;
  if c.remise_le is null then return e || jsonb_build_object('campagne', jsonb_build_object('id', c.id, 'titre', c.titre, 'message', c.message, 'fin', c.fin)); end if;
  select * into p from noisette_propositions where campagne_id = c.id and archer_id = p_archer and statut = 'acceptee';
  return e || jsonb_build_object('remise', jsonb_build_object('id', c.id, 'titre', c.titre, 'raison', p.raison, 'montant', p.montant,
    'laureats', case when c.noms_publics then coalesce((select jsonb_agg(trim(coalesce(d.data->>'prenom', '') || ' ' || left(coalesce(d.data->>'nom', ''), 1)) order by d.data->>'prenom')
      from noisette_propositions q join docs d on d.owner = q.carnet and d.col = 'archers' and d.id = q.archer_id where q.campagne_id = c.id and q.carnet = p_owner and q.statut = 'acceptee'), '[]'::jsonb) else '[]'::jsonb end));
end $$;

-- un entrainement d'avant la mise en service ne donne pas de noisettes
create or replace function public.nz_coach_seance(p_seance text, p_archer text, p_motif text, p_donner boolean) returns integer language plpgsql security definer set search_path to 'public' as $$
declare k uuid := public.nz_mon_carnet(); s jsonb; j date; sem date; club text; cle text := 'seance:' || k || ':' || p_seance; d integer; m text := left(trim(coalesce(p_motif, '')), 120);
begin
  if k is null or not public.nz_carnet_ouvert(k) then raise exception 'gains fermes'; end if;
  select data into s from docs where owner = k and col = 'seances' and id = p_seance;
  if s is null or not (k = auth.uid() or public.enc_peut(k, 'seances', p_seance, s, true)) then raise exception 'acces refuse'; end if;
  j := (s->>'date')::date; sem := date_trunc('week', j)::date; club := s->>'clubId';
  if j > public.nz_jour() then raise exception 'seance a venir'; end if;
  if j < public.nz_jour() - 7 or j < (select gains_depuis from boutique_reglages where owner = public.admin_uid()) then raise exception 'seance trop ancienne'; end if;
  perform pg_advisory_xact_lock(hashtextextended('nz:' || k || ':' || club, 0));
  if not p_donner then return public.nz_gagner(k, p_archer, cle, 'seance', 0, 'Annulé par l''entraîneur'); end if;
  if m = '' then raise exception 'motif obligatoire'; end if;
  if not public.nz_mon_archer(k, p_archer) then raise exception 'acces refuse'; end if;
  if public.nz_moi(k, p_archer) then raise exception 'pas pour soi-meme'; end if;
  if not coalesce(s->'presents' ? p_archer, false) then raise exception 'archer absent'; end if;
  if not public.nz_peut_gagner(k, p_archer) then raise exception 'archer non concerne'; end if;
  if (select count(*) from noisette_gains g where g.carnet = k and g.cle = 'seance:' || k || ':' || p_seance and g.montant > 0 and g.archer_id <> p_archer) >= 3 then raise exception 'maximum 3 par seance'; end if;
  if (select coalesce(sum(montant), 0) from noisette_gains g where g.carnet = k and g.club_id = club and g.source = 'seance' and g.semaine = sem and not (g.cle = 'seance:' || k || ':' || p_seance and g.archer_id = p_archer)) + 10 > 100 then raise exception 'maximum semaine'; end if;
  return public.nz_gagner(k, p_archer, cle, 'seance', 10, m, club, sem);
end $$;

commit;

-- Allumage le 1er janvier 2027 a 0 h 01 (heure de Paris), seulement si l'interrupteur est encore sur « Test ». La tache se retire ensuite.
select cron.schedule('noisettes-allumage-2027', '1 23 31 12 *', $c$
  update public.boutique_reglages set gains = 'actif', gains_depuis = date '2027-01-01', updated_at = now() where owner = public.admin_uid() and gains = 'test';
  select public.nz_mensuel();
  select cron.unschedule('noisettes-allumage-2027');
$c$);
