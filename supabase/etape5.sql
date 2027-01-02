-- Onze d'Or : étape 5 (nouveaux systèmes et échanges). À coller dans Supabase > SQL Editor, puis « Run ».
-- À lancer après etape4.sql. Peut être relancé sans risque.
alter table public.equipes drop constraint if exists equipes_systeme_check;
alter table public.equipes add constraint equipes_systeme_check
  check (systeme in ('4-3-3','4-4-2','4-4-2 losange','4-3-1-2','4-3-2-1','4-2-3-1','3-5-2','3-4-3','5-3-2'));

-- Même ordre que team.js : gardien puis défense vers attaque, de gauche à droite.
create or replace function private.places(p_systeme text) returns text[] language sql immutable as $$
  select string_to_array(case p_systeme
    when '4-3-3' then 'GB DG DC DC DD MC MDC MC AG BU AD'
    when '4-4-2' then 'GB DG DC DC DD MG MC MC MD BU BU'
    when '4-4-2 losange' then 'GB DG DC DC DD MDC MC MC MOC BU BU'
    when '4-3-1-2' then 'GB DG DC DC DD MC MDC MC MOC BU BU'
    when '4-3-2-1' then 'GB DG DC DC DD MC MDC MC MOC MOC BU'
    when '4-2-3-1' then 'GB DG DC DC DD MDC MDC MG MOC MD BU'
    when '3-5-2' then 'GB DC DC DC MG MC MDC MC MD BU BU'
    when '3-4-3' then 'GB DC DC DC MG MC MC MD AG BU AD'
    when '5-3-2' then 'GB DG DC DC DC DD MC MDC MC BU BU'
  end, ' ')
$$;

create or replace function private.ligne(p_poste text) returns text language sql immutable as $$
  select case when p_poste in ('DD','DG','DC') then 'defense'
              when p_poste in ('MDC','MC','MOC','MD','MG') then 'milieu'
              when p_poste in ('AD','AG','BU') then 'attaque' end
$$;

-- Échange deux joueurs de la même ligne, une fois les 11 choisis et avant la mentalité.
create or replace function public.echanger(p_competition uuid, p_place_a int, p_place_b int) returns json
language plpgsql security definer set search_path = public as $$
declare e equipes; a tirages; b tirages; ja private.joueurs; jb private.joueurs; v_places text[];
begin
  select * into e from equipes where competition_id = p_competition and coach = auth.uid() for update;
  if not found then raise exception 'Tu ne participes pas à cette compétition.'; end if;
  if e.mentalite is not null then raise exception 'Ta composition est déjà validée.'; end if;
  if (select count(*) from tirages where equipe_id = e.id and choisi is not null) <> 11 then
    raise exception 'Termine d''abord tes 11 tirages.';
  end if;
  select * into a from tirages where equipe_id = e.id and place = p_place_a;
  select * into b from tirages where equipe_id = e.id and place = p_place_b;
  if a.numero is null or b.numero is null or a.numero = b.numero then raise exception 'Choisis deux joueurs différents.'; end if;
  v_places := private.places(e.systeme);
  if private.ligne(v_places[p_place_a + 1]) is distinct from private.ligne(v_places[p_place_b + 1])
     or private.ligne(v_places[p_place_a + 1]) is null then
    raise exception 'Échange possible seulement entre défenseurs, entre milieux ou entre attaquants.';
  end if;
  select * into ja from private.joueurs where id = a.choisi;
  select * into jb from private.joueurs where id = b.choisi;
  update tirages set place = null where equipe_id = e.id and numero = a.numero;
  update tirages set place = p_place_a, note_effective = private.note_au_poste(jb.note, jb.postes, v_places[p_place_a + 1])
    where equipe_id = e.id and numero = b.numero;
  update tirages set place = p_place_b, note_effective = private.note_au_poste(ja.note, ja.postes, v_places[p_place_b + 1])
    where equipe_id = e.id and numero = a.numero;
  return public.draft(p_competition);
end $$;

revoke execute on function public.echanger from public, anon;
grant execute on function public.echanger to authenticated;
