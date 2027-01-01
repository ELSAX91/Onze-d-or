// Ces deux valeurs sont publiques par conception. Ne jamais mettre ici une clé « secret » ou « service_role ».
const base = window.supabase.createClient(
  'https://oqxcvxwcobuuzejkjbpb.supabase.co',
  'sb_publishable_X3OH0NFpRYQOThQnfieJBA_wqPaoMqK'
);

// Appelle une fonction de la base, avec une connexion anonyme créée au premier besoin.
async function appeler(fonction, parametres) {
  const { data: { session } } = await base.auth.getSession();
  if (!session) {
    const { error } = await base.auth.signInAnonymously();
    if (error) throw new Error('Connexion impossible : ' + error.message);
  }
  const { data, error } = await base.rpc(fonction, parametres);
  if (error) throw new Error(error.message);
  return data;
}
