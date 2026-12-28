# Jeu de démonstration MS6

`seed-demo.mjs` remplit une instance locale de ms-training avec un jeu cohérent, **uniquement par l'API**. Les écrans affichent ensuite ces données depuis la base : rien n'est codé en dur dans l'application.

Le contenu (`catalogue-demo.json`) comprend neuf formations publiées, un brouillon et une formation archivée, avec sessions datées et localisées, QCM et mises en situation.

## Lancer

Il faut Node.js 22 ou plus, Keycloak démarré avec le royaume du projet, et ms-training démarré.

```powershell
node services/ms-training/demo-data/seed-demo.mjs --api http://localhost:8086 --confirmer
```

- Le script ajoute des données dans la base utilisée par l'adresse indiquée. Sans `--confirmer`, il s'arrête avant tout appel.
- Il n'accepte que des adresses locales et ne modifie ni ne supprime aucune ligne existante.
- Une formation du jeu déjà présente (même titre) est laissée telle quelle; seules les formations manquantes sont ajoutées.
- Il se connecte avec les comptes de test déclarés dans `infrastructure/keycloak/realm-rescueops.json`; il ne crée aucun compte.
- Une exécution interrompue peut laisser une formation incomplète; une seconde exécution ne la complète pas.

## Ce qu'on peut montrer

Le formateur est Nadia Mansour, l'apprenant Youssef Chaabane.

| Formation | Situation de l'apprenant |
|---|---|
| Initiation aux premiers secours | QCM réussi, simulation terminée, certifié |
| Coordination des interventions d'urgence | Exige la certification précédente; échec puis réussite, certifié |
| Gestion de crise et communication opérationnelle | Certification révoquée avec son motif |
| Sécurité et prévention des risques | Inscrit, rien de commencé |
| Communication entre équipes de secours | QCM échoué, simulation à reprendre |
| Organisation et logistique des interventions | QCM réussi, branche courte de la simulation, certifié |
| Lutte contre les incendies en milieu urbain | QCM réussi à 75 %, simulation terminée, certifié |
| Intervention lors d'une inondation | QCM échoué à 50 %, simulation terminée |
| Triage des victimes lors d'un afflux massif | Inscrit, seconde session annulée |

Les scores, numéros de certificat et statistiques sont calculés par ms-training. Les noms d'autres personnes viennent de ms-user : sans ce service, les écrans du formateur affichent « Identité indisponible ».

## Préparer un autre PC (tout dans Docker)

1. Récupérer la branche `feature/ms-training`.
2. Copier `.env.example` en `.env` si le fichier n'existe pas, puis choisir dans `GATEWAY_HOST_PORT` un port libre hors 8081-8087, par exemple 8090.
3. Lancer `docker compose up -d --build`. Flyway met `training_db` à jour au démarrage de ms-training.
4. Charger le jeu de démonstration. ms-training n'a pas de port publié dans ce mode : l'adresse est celle du load balancer.

   ```powershell
   node services/ms-training/demo-data/seed-demo.mjs --api http://localhost:8090 --confirmer
   ```

5. Se connecter une fois avec le compte apprenant et ouvrir « Mon profil » : ms-user crée alors son profil, et son nom apparaît chez le formateur.
6. Ouvrir https://localhost:8443.

Les identifiants des comptes diffèrent d'un PC à l'autre. Le script les lit dans Keycloak à chaque exécution : il faut donc le lancer sur le PC de la démonstration, et non y copier une sauvegarde de la base.

Le QR code des certificats ouvre une adresse `localhost`. Il fonctionne dans le navigateur du PC, pas depuis un téléphone.
