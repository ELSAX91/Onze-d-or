# Onze d'Or

Étapes 2 à 4 : compétitions, maillot, système, draft, mentalité et révélation des équipes. Les matchs arrivent ensuite.

## Installer la base (une seule fois)
1. Supabase > Authentication > Sign In / Providers : activer « Allow anonymous sign-ins ».
2. Supabase > SQL Editor > New query : coller tout `supabase/schema.sql`, puis Run. Faire de même ensuite, dans l'ordre, avec `etape3.sql`, `etape4.sql`, `etape5.sql`, puis le fichier privé `joueurs.sql` (hors dépôt).
3. Nouvelle requête, avec ta propre phrase (12 caractères minimum), puis Run :
   `select private.definir_code_organisateur('ta phrase secrète');`

Ne jamais écrire cette phrase dans un fichier du dépôt.

## Publier
GitHub > Settings > Pages > « Deploy from a branch », branche `main`, dossier `/ (root)`.

## Tester
1. Sur un téléphone : créer une compétition et noter le code de récupération.
2. Sur un second : rejoindre avec le code à 6 caractères.
3. Les deux équipes doivent apparaître dans le salon (actualisé toutes les 5 secondes).

## Ne jamais mettre dans ce dépôt
La base de joueurs (CSV/JSON), les clés `secret` ou `service_role`, le mot de passe de la base, le code organisateur.
