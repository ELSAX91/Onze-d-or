-- Onze d'Or : étape 4 (draft). À coller dans Supabase > SQL Editor, puis « Run ».
-- À lancer après etape3.sql. Peut être relancé sans risque.

create table if not exists private.joueurs (
  id int generated always as identity primary key,
  nom text not null unique,
  nation text not null,
  note int not null check (note between 80 and 100),
  postes text[] not null check (array_length(postes,1) between 1 and 3)
);

alter table public.equipes
  add column if not exists mentalite text check (mentalite in ('offensive','equilibree','defensive'));

-- Une seule table pour les tirages et la composition.
create table if not exists public.tirages (
  equipe_id uuid not null references public.equipes on delete cascade,
  numero int not null check (numero between 1 and 11),
  joueur1 int not null references private.joueurs,
  joueur2 int not null references private.joueurs,
  choisi int references private.joueurs,
  place int check (place between 0 and 10),
  note_effective int,
  primary key (equipe_id, numero),
  unique (equipe_id, place),
  unique (equipe_id, choisi)
);
alter table public.tirages enable row level security;
revoke all on public.tirages from anon, authenticated;

create or replace function private.categorie(p_note int) returns text language sql immutable as $$
  select case when p_note >= 94 then 'noir' when p_note >= 90 then 'or' else 'argent' end
$$;

-- Emplacements : gardien puis défense vers attaque, de gauche à droite (même ordre que team.js).
create or replace function private.places(p_systeme text) returns text[] language sql immutable as $$
  select string_to_array(case p_systeme
    when '4-3-3' then 'GB DG DC DC DD MC MDC MC AG BU AD'
    when '4-4-2' then 'GB DG DC DC DD MG MC MC MD BU BU'
    when '4-2-3-1' then 'GB DG DC DC DD MDC MDC MG MOC MD BU'
    when '3-5-2' then 'GB DC DC DC MG MC MDC MC MD BU BU'
    when '3-4-3' then 'GB DC DC DC MG MC MC MD AG BU AD'
    when '5-3-2' then 'GB DG DC DC DC DD MC MDC MC BU BU'
  end, ' ')
$$;

-- Matrice des postes compatibles avec le poste principal (modifiable ici).
create or replace function private.compatibles(p_a text, p_b text) returns boolean language sql immutable as $$
  select exists (select 1 from unnest(array[
    'DD-DC','DG-DC','DD-DG','DD-MD','DG-MG','DC-MDC','MDC-MC','MC-MOC','MC-MD','MC-MG','MD-MG',
    'MD-AD','MG-AG','MOC-AD','MOC-AG','MOC-BU','AD-AG','AD-BU','AG-BU']) as paire
    where paire in (p_a || '-' || p_b, p_b || '-' || p_a))
$$;

-- Note du joueur à ce poste. NULL = interdit (gardien dans le champ ou l'inverse).
create or replace function private.note_au_poste(p_note int, p_postes text[], p_poste text) returns int
language sql immutable set search_path = public as $$
  select case
    when (p_postes[1] = 'GB') <> (p_poste = 'GB') then null
    when p_postes[1] = p_poste then p_note
    when p_poste = any(p_postes) then p_note - 3
    when private.compatibles(p_postes[1], p_poste) then p_note - 8
    else p_note - 20
  end
$$;

-- p_gardien : null = tous les joueurs, true = gardiens seulement, false = joueurs de champ seulement.
create or replace function private.tirer(p_exclus int[], p_gardien boolean) returns int
language plpgsql volatile set search_path = public as $$
declare r float8 := random(); v_cat text; v_id int;
begin
  v_cat := case when r < 0.07 then 'noir' when r < 0.32 then 'or' else 'argent' end;
  select id into v_id from private.joueurs
  where id <> all(p_exclus) and private.categorie(note) = v_cat
    and (p_gardien is null or (postes[1] = 'GB') = p_gardien)
  order by random() limit 1;
  if v_id is null then
    select id into v_id from private.joueurs
    where id <> all(p_exclus) and (p_gardien is null or (postes[1] = 'GB') = p_gardien)
    order by random() limit 1;
  end if;
  if v_id is null then raise exception 'La base de joueurs est vide ou incomplète.'; end if;
  return v_id;
end $$;

create or replace function private.composition(p_equipe uuid) returns json
language sql stable set search_path = public as $$
  select coalesce(json_agg(json_build_object('place', t.place, 'poste', (private.places(e.systeme))[t.place + 1],
      'nom', j.nom, 'nation', j.nation, 'note', t.note_effective, 'categorie', private.categorie(j.note)) order by t.place), '[]'::json)
  from tirages t join equipes e on e.id = t.equipe_id join private.joueurs j on j.id = t.choisi
  where t.equipe_id = p_equipe
$$;

create or replace function private.note_equipe(p_equipe uuid) returns numeric
language sql stable set search_path = public as $$
  select round(avg(note_effective), 1) from tirages where equipe_id = p_equipe and choisi is not null
$$;

-- Vrai quand toutes les places sont prises et toutes les équipes validées.
create or replace function private.revelee(p_competition uuid) returns boolean
language sql stable set search_path = public as $$
  select count(*) filter (where e.mentalite is not null) = c.places
  from competitions c join equipes e on e.competition_id = c.id
  where c.id = p_competition group by c.places
$$;

-- État de ma draft. Crée le tirage suivant s'il n'existe pas encore (il est enregistré avant d'être montré).
create or replace function public.draft(p_competition uuid) returns json
language plpgsql security definer set search_path = public as $$
declare e equipes; t tirages; v_faits int; v_places text[]; v_gardien boolean; v_exclus int[]; a int; b int; v_cartes json;
begin
  select * into e from equipes where competition_id = p_competition and coach = auth.uid() for update;
  if not found then raise exception 'Tu ne participes pas à cette compétition.'; end if;
  if e.systeme is null then raise exception 'Choisis d''abord ton système tactique.'; end if;
  v_places := private.places(e.systeme);
  select count(*), coalesce(array_agg(choisi), '{}') into v_faits, v_exclus
  from tirages where equipe_id = e.id and choisi is not null;

  if v_faits < 11 then
    select * into t from tirages where equipe_id = e.id and numero = v_faits + 1;
    if not found then
      if exists (select 1 from tirages where equipe_id = e.id and place = 0) then v_gardien := false;
      elsif v_faits = 10 then v_gardien := true;
      end if;
      a := private.tirer(v_exclus, v_gardien);
      b := private.tirer(v_exclus || a, v_gardien);
      insert into tirages (equipe_id, numero, joueur1, joueur2) values (e.id, v_faits + 1, a, b) returning * into t;
    end if;
    select json_agg(json_build_object('id', j.id, 'nom', j.nom, 'nation', j.nation, 'note', j.note, 'postes', j.postes,
        'categorie', private.categorie(j.note),
        'notes', (select json_agg(case when exists (select 1 from tirages x where x.equipe_id = e.id and x.place = p.i - 1)
                                  then null else private.note_au_poste(j.note, j.postes, p.poste) end order by p.i)
                  from unnest(v_places) with ordinality as p(poste, i))) order by (j.id = t.joueur1) desc)
      into v_cartes from private.joueurs j where j.id in (t.joueur1, t.joueur2);
  end if;

  return json_build_object('numero', v_faits + 1, 'systeme', e.systeme, 'cartes', v_cartes,
    'composition', private.composition(e.id), 'note', private.note_equipe(e.id), 'mentalite', e.mentalite);
end $$;

create or replace function public.choisir(p_competition uuid, p_numero int, p_joueur int, p_place int) returns json
language plpgsql security definer set search_path = public as $$
declare e equipes; t tirages; j private.joueurs; v_note int;
begin
  select * into e from equipes where competition_id = p_competition and coach = auth.uid() for update;
  if not found then raise exception 'Tu ne participes pas à cette compétition.'; end if;
  select * into t from tirages where equipe_id = e.id and numero = p_numero and choisi is null;
  if not found then raise exception 'Ce tirage est déjà validé. Recharge la page.'; end if;
  if p_joueur is null or p_joueur not in (t.joueur1, t.joueur2) then raise exception 'Ce joueur ne fait pas partie du tirage.'; end if;
  if p_place is null or p_place not between 0 and 10 then raise exception 'Emplacement inconnu.'; end if;
  if exists (select 1 from tirages where equipe_id = e.id and place = p_place) then raise exception 'Emplacement déjà occupé.'; end if;
  select * into j from private.joueurs where id = p_joueur;
  v_note := private.note_au_poste(j.note, j.postes, (private.places(e.systeme))[p_place + 1]);
  if v_note is null then raise exception 'Un gardien va au but, un joueur de champ non.'; end if;
  update tirages set choisi = p_joueur, place = p_place, note_effective = v_note where equipe_id = e.id and numero = p_numero;
  return public.draft(p_competition);
end $$;

create or replace function public.valider_mentalite(p_competition uuid, p_mentalite text) returns json
language plpgsql security definer set search_path = public as $$
declare e equipes;
begin
  select * into e from equipes where competition_id = p_competition and coach = auth.uid() for update;
  if not found then raise exception 'Tu ne participes pas à cette compétition.'; end if;
  if p_mentalite is null then raise exception 'Choisis une mentalité.'; end if;
  if e.mentalite is not null then raise exception 'Ta composition est déjà validée.'; end if;
  if (select count(*) from tirages where equipe_id = e.id and choisi is not null) <> 11 then
    raise exception 'Termine d''abord tes 11 tirages.';
  end if;
  update equipes set mentalite = p_mentalite where id = e.id;
  return json_build_object('id', p_competition);
end $$;

-- Le système ne change plus dès le premier tirage.
create or replace function public.enregistrer_equipe(p_competition uuid, p_couleur1 text, p_couleur2 text, p_modele text, p_systeme text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare e equipes;
begin
  if p_systeme is null or p_couleur1 is null or p_couleur2 is null or p_modele is null then
    raise exception 'Choisis tes couleurs, ton maillot et ton système.';
  end if;
  select * into e from equipes where competition_id = p_competition and coach = auth.uid() for update;
  if not found then raise exception 'Tu ne participes pas à cette compétition.'; end if;
  if p_systeme is distinct from e.systeme and exists (select 1 from tirages where equipe_id = e.id) then
    raise exception 'Ta draft a commencé : le système ne peut plus changer.';
  end if;
  update equipes set couleur1 = p_couleur1, couleur2 = p_couleur2, modele = p_modele, systeme = p_systeme where id = e.id;
  return json_build_object('id', p_competition);
end $$;

-- Avant la révélation, on ne voit des adversaires que le maillot et l'avancement.
create or replace function public.salon(p_competition uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_revelee boolean;
begin
  if not exists (select 1 from equipes where competition_id = p_competition and coach = auth.uid()) then
    raise exception 'Tu ne participes pas à cette compétition.';
  end if;
  v_revelee := private.revelee(p_competition);
  return (select json_build_object('nom', c.nom, 'code', c.code, 'places', c.places, 'format', c.format,
      'hote', c.hote = auth.uid(), 'revelee', v_revelee,
      'equipes', (select json_agg(json_build_object('nom', e.nom, 'moi', e.coach = auth.uid(), 'hote', e.coach = c.hote,
                    'couleur1', e.couleur1, 'couleur2', e.couleur2, 'modele', e.modele, 'prete', e.systeme is not null,
                    'tirages', (select count(*) from tirages t where t.equipe_id = e.id and t.choisi is not null),
                    'validee', e.mentalite is not null,
                    'systeme', case when v_revelee or e.coach = auth.uid() then e.systeme end,
                    'mentalite', case when v_revelee or e.coach = auth.uid() then e.mentalite end,
                    'note', case when v_revelee or e.coach = auth.uid() then private.note_equipe(e.id) end,
                    'composition', case when v_revelee or e.coach = auth.uid() then private.composition(e.id) end
                  ) order by e.cree_le)
                  from equipes e where e.competition_id = c.id))
    from competitions c where c.id = p_competition);
end $$;

revoke execute on function public.draft, public.choisir, public.valider_mentalite, public.enregistrer_equipe, public.salon from public, anon;
grant execute on function public.draft, public.choisir, public.valider_mentalite, public.enregistrer_equipe, public.salon to authenticated;
