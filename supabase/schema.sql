-- Onze d'Or : étape 2. À coller dans Supabase > SQL Editor, puis « Run ». Peut être relancé sans risque.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

create table if not exists private.config (
  id int primary key default 1 check (id = 1),
  code_organisateur text not null
);

create table if not exists public.competitions (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  code text not null unique,
  hote uuid not null,
  places int not null check (places between 2 and 8),
  format text not null check (format in ('unique','serie','coupe')),
  cree_le timestamptz not null default now()
);

create table if not exists public.equipes (
  id uuid primary key default gen_random_uuid(),
  competition_id uuid not null references public.competitions on delete cascade,
  coach uuid not null,
  nom text not null,
  recuperation text not null unique,
  cree_le timestamptz not null default now(),
  unique (competition_id, coach)
);
create unique index if not exists equipes_nom on public.equipes (competition_id, lower(nom));

-- Aucun accès direct aux tables : le site passe uniquement par les fonctions ci-dessous.
alter table private.config enable row level security;
alter table public.competitions enable row level security;
alter table public.equipes enable row level security;
revoke all on public.competitions, public.equipes from anon, authenticated;

-- À exécuter seulement depuis le SQL Editor.
create or replace function private.definir_code_organisateur(p_code text) returns text
language plpgsql set search_path = public, extensions as $$
begin
  if length(coalesce(p_code,'')) < 12 then raise exception 'Choisis au moins 12 caractères.'; end if;
  insert into private.config values (1, crypt(p_code, gen_salt('bf', 10)))
  on conflict (id) do update set code_organisateur = excluded.code_organisateur;
  return 'Code organisateur enregistré.';
end $$;

create or replace function private.code_aleatoire(p_longueur int) returns text
language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(o, i) % 31, 1), '')
  from (select gen_random_bytes(p_longueur) as o) t, generate_series(0, p_longueur - 1) as i
$$;

create or replace function private.empreinte(p_code text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(digest(upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

create or replace function private.ajouter_equipe(p_competition uuid, p_nom text) returns text
language plpgsql set search_path = public, extensions as $$
declare v_code text := private.code_aleatoire(12); v_nom text := btrim(coalesce(p_nom,''));
begin
  if length(v_nom) not between 2 and 24 then raise exception 'Le nom d''équipe doit faire de 2 à 24 caractères.'; end if;
  if exists (select 1 from equipes where competition_id = p_competition and lower(nom) = lower(v_nom)) then
    raise exception 'Ce nom d''équipe est déjà pris.';
  end if;
  insert into equipes (competition_id, coach, nom, recuperation)
  values (p_competition, auth.uid(), v_nom, private.empreinte(v_code));
  return v_code;
end $$;

create or replace function public.creer_competition(p_code_organisateur text, p_nom text, p_places int, p_format text, p_equipe text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_recup text; v_nom text := btrim(coalesce(p_nom,''));
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  if not exists (select 1 from private.config where code_organisateur = crypt(coalesce(p_code_organisateur,''), code_organisateur)) then
    raise exception 'Code organisateur incorrect.';
  end if;
  if length(v_nom) not between 2 and 40 then raise exception 'Le nom de la compétition doit faire de 2 à 40 caractères.'; end if;
  if p_places is null or p_places not between 2 and 8 then raise exception 'De 2 à 8 participants.'; end if;
  insert into competitions (nom, code, hote, places, format)
  values (v_nom, private.code_aleatoire(6), auth.uid(), p_places,
          case when p_places > 2 then 'coupe' when p_format = 'serie' then 'serie' else 'unique' end)
  returning id into v_id;
  v_recup := private.ajouter_equipe(v_id, p_equipe);
  return json_build_object('id', v_id, 'recuperation', v_recup);
end $$;

create or replace function public.rejoindre_competition(p_code text, p_equipe text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare c competitions; v_recup text;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select * into c from competitions where code = upper(btrim(p_code)) for update;
  if not found then raise exception 'Aucune compétition avec ce code.'; end if;
  if exists (select 1 from equipes where competition_id = c.id and coach = auth.uid()) then
    return json_build_object('id', c.id, 'recuperation', null);
  end if;
  if (select count(*) from equipes where competition_id = c.id) >= c.places then
    raise exception 'La compétition est complète.';
  end if;
  v_recup := private.ajouter_equipe(c.id, p_equipe);
  return json_build_object('id', c.id, 'recuperation', v_recup);
end $$;

create or replace function public.reprendre_equipe(p_recuperation text)
returns json language plpgsql security definer set search_path = public, extensions as $$
declare e equipes;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select * into e from equipes where recuperation = private.empreinte(coalesce(p_recuperation,'')) for update;
  if not found then raise exception 'Code de récupération inconnu.'; end if;
  if exists (select 1 from equipes where competition_id = e.competition_id and coach = auth.uid() and id <> e.id) then
    raise exception 'Cet appareil a déjà une autre équipe dans cette compétition.';
  end if;
  update competitions set hote = auth.uid() where id = e.competition_id and hote = e.coach;
  update equipes set coach = auth.uid() where id = e.id;
  return json_build_object('id', e.competition_id);
end $$;

create or replace function public.salon(p_competition uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from equipes where competition_id = p_competition and coach = auth.uid()) then
    raise exception 'Tu ne participes pas à cette compétition.';
  end if;
  return (select json_build_object('nom', c.nom, 'code', c.code, 'places', c.places, 'format', c.format,
      'hote', c.hote = auth.uid(),
      'equipes', (select json_agg(json_build_object('nom', e.nom, 'moi', e.coach = auth.uid(), 'hote', e.coach = c.hote) order by e.cree_le)
                  from equipes e where e.competition_id = c.id))
    from competitions c where c.id = p_competition);
end $$;

create or replace function public.mes_competitions()
returns json language sql security definer set search_path = public, extensions as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'nom', c.nom, 'equipe', e.nom) order by e.cree_le desc), '[]'::json)
  from equipes e join competitions c on c.id = e.competition_id where e.coach = auth.uid()
$$;

revoke execute on function public.creer_competition, public.rejoindre_competition, public.reprendre_equipe, public.salon, public.mes_competitions from public, anon;
grant execute on function public.creer_competition, public.rejoindre_competition, public.reprendre_equipe, public.salon, public.mes_competitions to authenticated;
