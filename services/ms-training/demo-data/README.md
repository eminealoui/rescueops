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
- Une formation du jeu déjà présente (même titre) est laissée telle quelle; seules les formations manquantes sont ajoutées. De même, un apprenant déjà inscrit à une formation n'y reçoit rien de plus.
- Il se connecte avec les comptes de test déclarés dans `infrastructure/keycloak/realm-rescueops.json`. Les comptes absents de Keycloak sont signalés et ignorés.
- Une exécution interrompue peut laisser une formation incomplète; une seconde exécution ne la complète pas.

## Ce qu'on peut montrer

Le formateur est Nadia Mansour. Les six apprenants ont le même mot de passe que les autres comptes de test.

| Compte | Apprenant | Situation |
|---|---|---|
| `apprenant@rescueops.test` | Youssef Chaabane | Inscrit aux neuf formations : 5 certifications dont une révoquée, un QCM échoué, une simulation à reprendre |
| `apprenant2@rescueops.test` | Amira Ben Youssef | 4 certifications, dont le triage qui exige celle des premiers secours |
| `apprenant3@rescueops.test` | Mehdi Khelifi | 3 certifications, dont une après un second passage du QCM |
| `apprenant4@rescueops.test` | Salma Ayari | Premiers secours à reprendre, 2 autres certifications |
| `apprenant5@rescueops.test` | Omar Chebbi | 1 certification, un QCM échoué, deux formations à commencer |
| `apprenant6@rescueops.test` | Rania Zouari | Premiers secours réussis **sans certificat** : le formateur peut le délivrer pendant la démonstration |

Les scores, numéros de certificat et statistiques sont calculés par ms-training.

Dans Statistiques, choisir « 90 jours à venir » pour voir le remplissage des sessions : elles sont toutes planifiées après le lancement du script, car l'API refuse une session passée. Les inscriptions et résultats portent la date du lancement et forment donc une seule barre.

Les noms viennent de ms-user : sans ce service, les écrans du formateur affichent « Identité indisponible ». Quand l'adresse donnée au script est celle de la Gateway ou du load balancer, il ouvre le profil de chaque apprenant dans ms-user, ce qui le crée. Si ms-user était arrêté, le relancer puis relancer le script : il n'ajoute alors que les profils.

## Préparer un autre PC (tout dans Docker)

1. Récupérer la branche `feature/ms-training`.
2. Copier `.env.example` en `.env` si le fichier n'existe pas, puis choisir dans `GATEWAY_HOST_PORT` un port libre hors 8081-8087, par exemple 8090.
3. Lancer `docker compose up -d --build`. Flyway met `training_db` à jour au démarrage de ms-training.
4. Ajouter les apprenants qui manquent dans Keycloak, puis charger le jeu de démonstration. ms-training n'a pas de port publié dans ce mode : l'adresse est celle du load balancer.

   ```powershell
   node services/ms-training/demo-data/ajouter-apprenants.mjs --confirmer
   node services/ms-training/demo-data/seed-demo.mjs --api http://localhost:8090 --confirmer
   ```

5. Ouvrir https://localhost:8443.

Keycloak ne lit `realm-rescueops.json` qu'à sa première installation. Sur un Keycloak déjà installé, `ajouter-apprenants.mjs` ajoute les comptes manquants avec l'accès administrateur du fichier `.env`, sans modifier ni effacer les comptes existants : inutile de le réinitialiser. Sur un Keycloak neuf, il n'ajoute rien.

Les identifiants des comptes diffèrent d'un PC à l'autre. Le script les lit dans Keycloak à chaque exécution : il faut donc le lancer sur le PC de la démonstration, et non y copier une sauvegarde de la base.

Le QR code des certificats ouvre une adresse `localhost`. Il fonctionne dans le navigateur du PC, pas depuis un téléphone.
