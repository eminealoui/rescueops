# 🎤 Script d'animateur : coaching de l'équipe sur le socle RescueOps

Durée : **1 h 45** (version courte de 1 h en bas). Public : les 5 coéquipiers. Support : ton écran partagé + [ATELIER-EQUIPE.md](ATELIER-EQUIPE.md).
Règle d'or : **montrer en direct, pas lire**. Après chaque partie, pose une question à quelqu'un.

---

## La veille (30 min)

- [ ] Envoie au groupe : « Demain : `git pull origin develop`, `docker compose build`, et lisez le début de `docs/ATELIER-EQUIPE.md`. »
- [ ] Sur ton PC : `docker compose build` puis `docker compose --profile monitoring pull` (connexion rapide).
- [ ] Répète une fois la partie « suivre une requête » (minute 15 à 30).

## 30 minutes avant

```powershell
cd C:\Users\Dell\Downloads\discovery-server\rescueops
docker compose up -d lb ms-user ms-hospital
docker compose --profile monitoring up -d loki alloy grafana prometheus blackbox
docker compose ps
```

Onglets à ouvrir, dans cet ordre :
1. https://localhost:8443 (connecté en `coordinateur@rescueops.test`)
2. http://localhost:8761 (Eureka)
3. http://localhost:8888/ms-hospital/default (Config Server)
4. Grafana « Santé des services » et « Logs centralisés »
5. IntelliJ ouvert sur le projet
6. Un PowerShell dans le dossier `rescueops`

---

## 0:00 – 0:05 · Introduction

**Dire :**
> « Le prof m'a demandé de vous montrer le socle. Le but : que chacun sache comment une requête arrive à son service, ce que le socle fait à sa place, et les quelques lignes qu'il doit écrire. Vous n'aurez à toucher à aucune brique d'infrastructure. On finit par un atelier sur VOTRE service, et chacun devra savoir l'expliquer à l'oral. »

**Montrer :** rien, juste l'ordre du jour : vue d'ensemble → une requête en direct → les briques → atelier.

---

## 0:05 – 0:15 · La vue d'ensemble

**Montrer :** le schéma du [README](../README.md#architecture) (partage l'écran sur le README dans GitHub ou IntelliJ).

**Dire, en suivant le schéma de gauche à droite :**
> « 1. Le navigateur parle en HTTPS à **Nginx**, notre load balancer. Il protège (limite de requêtes, en-têtes de sécurité) et répartit entre **2 Gateways**.
> 2. La **Gateway** est la porte d'entrée de l'API : elle vérifie le jeton et envoie `/api/emergencies/**` vers `ms-emergency`, etc.
> 3. Elle ne connaît aucune adresse : elle demande à **Eureka**, l'annuaire où chaque service s'inscrit.
> 4. Au démarrage, chaque service lit sa config dans le **Config Server**.
> 5. **Keycloak** connecte les utilisateurs et donne le jeton. **RabbitMQ** transporte les événements entre services.
> 6. Chaque service a **sa propre base**, avec un compte MySQL qui ne voit qu'elle. »

**Question au groupe :** « Si on ajoute une 2e instance de ms-hospital, qu'est-ce qu'il faut changer dans la Gateway ? »
→ Réponse attendue : **rien**, Eureka la fait connaître et `lb://` répartit.

---

## 0:15 – 0:30 · Suivre une requête en direct (le moment clé)

**1. Le navigateur (3 min)**
- Onglet application → page **Hôpitaux**. Touche **F12** → onglet *Réseau* → clique sur l'appel `capacities`.
- **Montrer** les en-têtes : `Authorization: Bearer ...` (le jeton), `X-Correlation-Id`, `X-Gateway-Instance` (quelle Gateway a répondu).
- **Dire :** « Le front n'appelle que `/api/...`, jamais une adresse de service. »

**2. Eureka (2 min)**
- Onglet Eureka : `API-GATEWAY` a **2 instances**, chaque service est inscrit avec son adresse.

**3. Le load balancer et la panne (5 min)**
```powershell
1..6 | ForEach-Object { (curl.exe -k -s -D - -o NUL https://localhost:8443/api/hospitals | Select-String "X-Gateway-Instance").Line }
docker compose kill api-gateway-1
```
- **Montrer :** les adresses alternent ; après le `kill`, l'application marche toujours. Grafana « Santé des services » : la case `api-gateway` passe au **rouge** sous 30 à 60 s, la disponibilité devient **orange**.
- **Dire :** « Une panne d'une Gateway ne coupe pas l'application, et le heartbeat la signale. Un arrêt propre (`stop`), lui, ne déclenche pas d'alerte : la Gateway se désinscrit d'Eureka avant de partir. »
```powershell
docker compose start api-gateway-1
```

**4. Les logs (5 min)**
```powershell
curl.exe -k -s -o NUL -H "X-Correlation-Id: coaching-001" https://localhost:8443/api/hospitals/abc
```
- Grafana « Logs centralisés » → Rechercher `coaching-001` → la ligne **Nginx** puis la ligne **Gateway** de la même requête.
- **Dire :** « Vos services aussi : chaque `log.info` porte cet identifiant. Quand un utilisateur signale une erreur, on cherche son `correlationId` et on voit tout le parcours. »

**Question au groupe :** « Qui crée le `correlationId` si le navigateur n'en envoie pas ? » → **Nginx**, puis la Gateway le transmet.

---

## 0:30 – 0:55 · Les briques, une par une (3 minutes chacune)

Pour chacune : **quoi** (1 phrase), **pourquoi** (1 phrase), **montrer le fichier**, **ce que ça change pour eux**.

| Min | Brique | Montrer | Phrase clé pour eux |
|---|---|---|---|
| 0:30 | Config Server | onglet `localhost:8888/ms-hospital/default`, puis `config-repo/application.yml` et la ligne `optional:configserver:` dans `services/ms-hospital/src/main/resources/application.yml` | « Votre seule ligne modifiée. Si le Config Server est arrêté, votre service démarre quand même. » |
| 0:33 | Gateway | `infrastructure/api-gateway/src/main/resources/application.yml`, les routes `lb://` | « Vos routes existent déjà. Gardez le préfixe `/api/xxx`. » |
| 0:36 | Sécurité | `TransfertController` : `@PreAuthorize`, puis `CurrentUser` dans `rescueops-common` | « Le jeton est vérifié pour vous. Vous déclarez seulement les rôles sur chaque route. » |
| 0:39 | Droits fins | `TransfertService.verifierProprietaireOuHopital` | « Le rôle ne suffit pas toujours : ici, on n'annule que SA demande, sauf coordinateur ou admin. » |
| 0:42 | Erreurs | une réponse `401` en JSON (`code`, `correlationId`) | « Lancez les exceptions de `rescueops-common` (`NotFoundException`...) : le format JSON est automatique. » |
| 0:45 | Feign | `@FeignClient(name = "ms-user")` dans le README de ms-user | « On appelle un service par son nom. Le jeton suit tout seul. » |
| 0:48 | RabbitMQ | `HospitalEventPublisher` (publication) et le tableau « Qui parle à qui » du guide | « Pour prévenir sans attendre de réponse. Toujours avec `RescueOpsEvent.of(...)`. » |
| 0:51 | Docker | `docker-compose.yml` (`extends`, `depends_on: service_healthy`) et `docker/java-service.Dockerfile` | « Un seul Dockerfile pour tous. Votre service est déjà dans le compose. » |
| 0:53 | Base de données | la preuve : `hospital_svc` ne peut pas lire `user_db` (voir ci-dessous) | « Jamais la base d'un autre : on passe par son API ou ses événements. » |

Preuve « une base par service » (0:53) :
```powershell
docker compose exec mysql sh -c 'mysql -uhospital_svc -p"$HOSPITAL_DB_PASSWORD" -e "SELECT COUNT(*) FROM user_db.user_profile;"'
```
→ `ERROR 1142 ... SELECT command denied`.

**Question au groupe :** « Ton service a besoin du nom d'un utilisateur. Tu fais comment ? » → **Feign** vers `ms-user` (`summary`), pas de requête SQL.

---

## 0:55 – 1:00 · Pause

Pendant la pause : vérifie que chacun a Docker démarré et le projet à jour.

---

## 1:00 – 1:40 · Atelier sur leur service ([ATELIER-EQUIPE.md](ATELIER-EQUIPE.md))

**Organisation :** chacun sur son PC. Toi, tu circules. Si un PC est trop lent, la personne fait l'exercice 3 sur ton écran.

| Min | Exercice | Ce que tu vérifies chez chacun |
|---|---|---|
| 1:00 | 0. Socle lancé | `docker compose ps` tout `healthy` |
| 1:05 | 1. Service + ping | son service dans Eureka, réponse `statut : UP` |
| 1:13 | 2. Config centralisée | « Bonjour depuis le Config Server » |
| 1:21 | 3. Logs + correlationId | les 3 lignes dans Grafana (Nginx, Gateway, son service) |
| 1:29 | 4. `@PreAuthorize` | 200 avec le bon rôle, **403** `ACCES_REFUSE` avec citoyen |
| 1:35 | 5. Feign | `displayName : Ines Gharbi` |

**Pièges fréquents (et la réponse) :**
| Symptôme | Cause | Solution |
|---|---|---|
| `503` | service pas encore dans Eureka | attendre 30 s |
| `401` | jeton expiré (15 min) | reprendre `$TOKEN` |
| script `get-token.ps1` bloqué | politique PowerShell | `Set-ExecutionPolicy -Scope Process Bypass` |
| ex. 2 affiche la valeur locale | service pas redémarré, ou faute dans `config-repo/ms-xxx.yml` | vérifier `localhost:8888/ms-xxx/default`, redémarrer |
| ex. 3 rien dans Grafana | service lancé dans IntelliJ, pas dans Docker | `docker compose up -d --build ms-xxx` |
| ex. 5 `404 RESSOURCE_INTROUVABLE` | profil jamais créé dans ms-user | appeler `GET /api/users/me` une fois |
| deux réponses différentes au ping | service lancé à la fois dans IntelliJ et Docker | normal : 2 instances, le load balancing marche ! Arrêter l'une |

---

## 1:40 – 1:45 · Bilan et oral

**Dire :**
> « Le prof va interroger chacun de nous sur l'architecture. Il faut savoir répondre à ces 5 questions sur votre service. »

Fais répondre **une personne différente** à chaque question du tableau « Ce que le prof peut te demander » à la fin de la fiche d'atelier.

**Consignes finales :**
1. Supprimer le code de l'atelier avant de commiter.
2. Toujours : `@PreAuthorize` sur chaque route, `CurrentUser` pour l'utilisateur, Feign ou RabbitMQ pour les autres services.
3. Une question sur le socle : me demander avant de modifier la Gateway, `rescueops-common`, le realm Keycloak ou le compose (règle n°1).

---

## Version courte (1 h)

| Min | Contenu |
|---|---|
| 0:00 – 0:05 | Introduction |
| 0:05 – 0:12 | Vue d'ensemble |
| 0:12 – 0:25 | Suivre une requête (navigateur, load balancer et panne, logs) |
| 0:25 – 0:35 | Briques essentielles seulement : Config Server, sécurité, Feign, base par service |
| 0:35 – 0:55 | Atelier : exercices 1, 4 et 5 |
| 0:55 – 1:00 | Bilan et questions de l'oral |

## Questions que l'équipe risque de te poser

| Question | Réponse courte |
|---|---|
| « Je dois modifier la Gateway pour ma route ? » | Non, elle existe déjà (`/api/xxx/**`). |
| « Je lance quoi pour développer ? » | Le socle (`docker-compose.infra.yml`) et ton service dans IntelliJ, profil `local`. Le compose complet sert à la démo. |
| « Pourquoi mon POST marche en curl mais pas dans le navigateur ? » | CORS : l'adresse du front doit être autorisée par la Gateway (c'est réglé pour 4200 et 8443). |
| « Où je mets un mot de passe ? » | Dans `.env` (jamais commité). Jamais dans `config-repo/` ni dans le code : GitGuardian le détecte sur la Pull Request. |
| « Mon service doit-il exposer des métriques ? » | C'est déjà fait par `rescueops-common` et le Config Server : `/actuator/prometheus`. |
