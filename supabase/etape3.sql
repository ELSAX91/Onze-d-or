-- Onze d'Or : étape 3 (maillot et système). À coller dans Supabase > SQL Editor, puis « Run ».
-- À lancer après schema.sql. Peut être relancé sans risque.
alter table public.equipes
  add column if not exists couleur1 text not null default '#111111' check (couleur1 ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists couleur2 text not null default '#D6B56C' check (couleur2 ~ '^#[0-9a-fA-F]{6}$'),
  add column if not exists modele text not null default 'uni' check (modele in ('uni','rayures','bandes','diagonale','bicolore','centrale')),
  add column if not exists systeme text check (systeme in ('4-3-3','4-4-2','4-2-3-1','3-5-2','3-4-3','5-3-2'));

create or replace function public.enregistrer_equipe(p_competition uuid, p_couleur1 text, p_couleur2 text, p_modele text, p_systeme text)
returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  if p_systeme is null or p_couleur1 is null or p_couleur2 is null or p_modele is null then
    raise exception 'Choisis tes couleurs, ton maillot et ton système.';
  end if;
  update equipes set couleur1 = p_couleur1, couleur2 = p_couleur2, modele = p_modele, systeme = p_systeme
  where competition_id = p_competition and coach = auth.uid();
  if not found then raise exception 'Tu ne participes pas à cette compétition.'; end if;
  return json_build_object('id', p_competition);
end $$;

-- Le système des adversaires reste secret : seul « prete » est visible.
create or replace function public.salon(p_competition uuid)
returns json language plpgsql security definer set search_path = public, extensions as $$
begin
  if not exists (select 1 from equipes where competition_id = p_competition and coach = auth.uid()) then
    raise exception 'Tu ne participes pas à cette compétition.';
  end if;
  return (select json_build_object('nom', c.nom, 'code', c.code, 'places', c.places, 'format', c.format,
      'hote', c.hote = auth.uid(),
      'equipes', (select json_agg(json_build_object('nom', e.nom, 'moi', e.coach = auth.uid(), 'hote', e.coach = c.hote,
                    'couleur1', e.couleur1, 'couleur2', e.couleur2, 'modele', e.modele, 'prete', e.systeme is not null,
                    'systeme', case when e.coach = auth.uid() then e.systeme end) order by e.cree_le)
                  from equipes e where e.competition_id = c.id))
    from competitions c where c.id = p_competition);
end $$;

revoke execute on function public.enregistrer_equipe, public.salon from public, anon;
grant execute on function public.enregistrer_equipe, public.salon to authenticated;
