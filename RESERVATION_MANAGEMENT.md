# Gestion des réservations

Ce dépôt publie le calendrier https://reservation-gitedusoulor-bain-sauna.netlify.app/.
Les lectures publiques et les créations passent par make-server-2b20b999, afin de respecter les annulations et restaurations depuis le cadenas du site principal. Les coordonnées ne sont plus lues publiquement. Les groupes de créneaux sont créés dans une transaction unique.

Les horaires de midi à 2h, les dates civiles locales, la limite de deux heures par jour et par gîte déclaré et EmailJS sont conservés. Les créneaux historiques du matin restent lisibles pour la gestion ; les nouvelles créations du matin sont refusées.

Le backend Supabase est déployé séparément depuis supabase/functions/server/index.tsx. Il dépend des transactions SQL définies dans le dépôt PresseBoule/les-gites-du-soulor. Après publication du nouveau frontend, appliquer la migration de protection des tables de réservations de ce dépôt principal.

Validation : npm test et npm run build. Aucun email de test ni réservation réelle n’est créé par la suite de tests.

## Nouvelle limite quotidienne (30 novembre 2026)

Le formulaire exige le choix d’un gîte (Le Soum, Le Tech, Le Suyen ou L’Estaing). Chaque créneau d’une heure donne accès au bain nordique **et** au sauna. Les deux heures peuvent être consécutives ou séparées. L’Edge Function transmet le gîte choisi ; la fonction SQL `soulor_create_wellness_group` compte les créneaux actifs du même gîte déclaré à la même date dans la transaction de création. Les créneaux des autres gîtes ne comptent pas. Une troisième heure est refusée avant l’enregistrement.

**Limite du contrôle :** l’accès public ne permet pas de prouver que le voyageur appartient au gîte choisi. Le contrôle est donc basé sur sa déclaration. Les réservations déjà enregistrées ne contiennent pas de gîte et ne peuvent pas être attribuées rétroactivement avec certitude ; elles ne sont pas modifiées et ne sont pas prises en compte dans le compteur par gîte. Une garantie stricte exige une identification du séjour et l’association des anciennes réservations. Le calendrier continue à bloquer les créneaux déjà occupés, quel que soit le gîte.

**Déploiement coordonné requis :** appliquer d’abord `supabase/migrations/20261130_wellness_daily_gite_limit.sql` dans le projet Supabase partagé, déployer ensuite `supabase/functions/server/index.tsx` sur l’Edge Function `make-server-2b20b999`, puis publier le frontend Netlify. Le backend refusera les anciens formulaires sans gîte : les onglets ouverts avant le déploiement doivent être actualisés. Un push GitHub seul ne déploie pas la fonction SQL ou l’Edge Function. Valider les scénarios en base isolée avant toute mise en production, sans écrire de fausses réservations dans les données réelles.
