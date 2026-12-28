# Jeu de démonstration PIDEV MS6

Ce dossier prépare un jeu fictif et reproductible pour une **instance ms-training isolée**. Aucun compte n’est créé. Le jeu repose sur deux comptes APPRENANT, un compte FORMATEUR et un compte ADMIN déjà existants; leurs jetons sont passés uniquement en variables d’environnement.

`catalogue-pidev.json` contient les six formations, prérequis, situations et questions. `seed-isolated-pidev.ps1` utilise exclusivement les routes MS6 existantes pour ajouter les formations, deux sessions par formation, un QCM et un scénario conditionnel. Il produit des tentatives par l’API, puis demande une certification seulement lorsque le backend retourne une réussite.

## Garde-fous

- Le script refuse le port `8086` du ms-training local et le Gateway `18080`.
- Il exige une cible loopback isolée et une confirmation littérale `ISOLATED-DATABASE-ONLY`.
- Il vérifie d’abord les quatre jetons et les autorisations. Il s’arrête si un titre PIDEV existe déjà.
- Il n’exécute aucun `DELETE`, `PUT`, `TRUNCATE`, `DROP`, Flyway ou commande SQL.
- Il ne crée ni faux utilisateur, ni compte Keycloak. Il ne révèle ni jeton, ni UUID apprenant dans ses sorties.
- Il n’a pas été exécuté pendant cette phase. L’instance RescueOps actuelle n’a reçu aucune donnée.
- Une exécution interrompue peut avoir laissé des données additives dans la base isolée. Le script refuse alors une seconde exécution; recréez cette base de démonstration isolée plutôt que de nettoyer la base RescueOps.

## Préparer et lancer l’instance isolée

Créez d’abord une base MySQL jetable et démarrez une instance MS6 séparée, configurée sur cette base et sur un port HTTP libre différent de `8086` et `18080` (exemple ci-dessous : `8087`). Ne réutilisez pas les variables de connexion de la base RescueOps actuelle. Le script ne peut pas déterminer à distance le schéma réellement configuré derrière une URL; l’opérateur doit confirmer cette isolation avant de fournir l’accusé.

Dans PowerShell, utilisez les jetons temporaires de comptes de démonstration existants :

```powershell
$env:RESCUEOPS_DEMO_API_BASE = 'http://localhost:8087'
$env:RESCUEOPS_DEMO_ISOLATED_ACK = 'ISOLATED-DATABASE-ONLY'
$env:RESCUEOPS_DEMO_TRAINER_TOKEN = '<jeton FORMATEUR existant>'
$env:RESCUEOPS_DEMO_LEARNER_A_TOKEN = '<jeton APPRENANT existant A>'
$env:RESCUEOPS_DEMO_LEARNER_B_TOKEN = '<jeton APPRENANT existant B>'
$env:RESCUEOPS_DEMO_ADMIN_TOKEN = '<jeton ADMIN existant>'
& '.\services\ms-training\demo-data\seed-isolated-pidev.ps1'
```

Les valeurs entre chevrons sont des indications; ne les enregistrez pas dans le dépôt. `RESCUEOPS_DEMO_API_BASE` est la racine HTTP de l’instance, sans `/api`. Les jetons restent en mémoire du processus PowerShell et ne sont pas écrits par le script. Retirez les variables après utilisation.

## Résultat déterministe

- **APPRENANT A** réussit les six QCM et suit la branche complète à trois situations. Les certifications sont demandées à MS6 après la réussite retournée par le serveur.
- **APPRENANT B** réussit les QCM des formations 1, 3 et 5 et choisit une réponse incorrecte aux autres. Il emprunte la branche conditionnelle courte sur la plupart des simulations et laisse une tentative en cours sur la troisième formation.
- Chaque formation a deux sessions datées dans le futur relatif au jour d’exécution. Les dates restent des dates de démonstration, pas des présences constatées.
- Le graphe généré est acyclique : une décision rejoint une situation précise, l’autre branche peut conclure plus tôt, et toutes les fins sont explicites. Les points et le score final sont toujours calculés par ms-training.

Les données sont ajoutées à partir d’une base isolée vierge. Le script ne promet pas d’instantané transactionnel commun à toutes les requêtes API.

## Parcours de soutenance

1. **Formateur** — ouvrir Formations → Gestion; vérifier les six fiches PIDEV, les sessions, QCM et scénarios conditionnels; ouvrir un scénario pour présenter son graphe et la révision publiée.
2. **Apprenant A** — ouvrir Formations → Progression; montrer les étapes accomplies, les scores QCM et simulations et les certifications. Ouvrir un scénario terminé pour le débriefing.
3. **Apprenant B** — ouvrir Progression; comparer les résultats partiels, les QCM échoués et la tentative active de la troisième formation; utiliser « Reprendre ».
4. **Formateur ou ADMIN** — ouvrir Progression, sélectionner une formation et filtrer l’état. Les noms affichés proviennent de ms-user selon le jeton et les autorisations courants.
5. **ADMIN** — ouvrir Gestion pour consulter le catalogue complet et confirmer l’accès transversal. Les routes et le backend restent les arbitres des droits.

Le tableau BI reste calculé par son contrat existant. Le jeu ne l’écrit pas, ne le remplace pas et n’y injecte aucune statistique synthétique.
