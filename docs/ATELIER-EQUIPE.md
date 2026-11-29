# 🛠️ Atelier équipe : brancher TON microservice sur le socle

Durée : 45 min à 1 h. Chacun travaille **sur son propre service** (`ms-xxx`, voir le tableau de [GUIDE-EQUIPE.md](GUIDE-EQUIPE.md)).
À la fin, tu sais : démarrer ton service, lire une config centralisée, suivre tes logs dans Grafana, protéger une route par rôle, appeler un autre service.

Dans les commandes, remplace :
- `ms-xxx` par ton service (`ms-emergency`, `ms-resource`, `ms-dispatch`, `ms-intervention`, `ms-training`) ;
- `xxx` dans les chemins d'API par ton préfixe : `emergencies`, `resources`, `dispatch`, `interventions`, `trainings` ;
- `8080` par la valeur de `GATEWAY_HOST_PORT` de ton `.env` si tu l'as changée.

---

## Avant l'atelier (à la maison, 15 min, avec une bonne connexion)

```powershell
git checkout feature/ms-xxx
git pull origin develop
docker compose build
```

Vérifie que Docker Desktop est démarré et que ton `.env` existe (`cp .env.example .env` sinon).

---

## Exercice 0 : lancer le socle (5 min)

**Pourquoi :** ton service a besoin de MySQL, Keycloak, RabbitMQ, Eureka, du Config Server et d'une Gateway. On lance le tout, sans les autres microservices.

```powershell
docker compose up -d lb ms-user
docker compose --profile monitoring up -d loki alloy grafana prometheus blackbox
docker compose ps
```

**Vérification attendue :** tout est `healthy` (sauf `rabbitmq-init` : `Exited`, c'est normal).

| Brique | Adresse |
|---|---|
| Eureka | http://localhost:8761 |
| Config Server | http://localhost:8888/ms-xxx/default |
| Grafana | http://localhost:3000 (1re connexion `admin` / `admin`, puis choisis un mot de passe) |
| API (par Nginx) | http://localhost:8080/api/... |

> PC avec peu de mémoire (8 Go) : saute la 2e ligne (monitoring). Tu feras l'exercice 3 sur l'écran de l'animateur.

---

## Exercice 1 : démarrer ton service et l'appeler par la Gateway (10 min)

**Pourquoi :** comprendre le chemin d'une requête : Nginx → Gateway → Eureka → ton service.

1. Dans IntelliJ, lance `XxxServiceApplication` avec le profil **`local`** (*Edit Configurations* → *Active profiles* : `local`).
2. Ouvre http://localhost:8761 : **ton service apparaît** dans la liste (`MS-XXX`).
3. Récupère un jeton et appelle ta route `ping` **par la Gateway** :

```powershell
$TOKEN = .\scripts\get-token.ps1 operateur@rescueops.test
Invoke-RestMethod http://localhost:8080/api/xxx/ping -Headers @{ Authorization = "Bearer $TOKEN" }
```

**Vérification attendue :**
```
service     : ms-xxx
statut      : UP
utilisateur : e1b99f1a-...        (le "sub" Keycloak)
roles       : {ROLE_OPERATEUR, ...}
```

**À retenir :** tu n'as écrit aucune adresse. La Gateway route `/api/xxx/**` vers `lb://ms-xxx`, et Eureka lui donne l'adresse de ton service.

**Si ça ne marche pas :**
- PowerShell refuse de lancer `get-token.ps1` (« l'exécution de scripts est désactivée ») : tape une fois `Set-ExecutionPolicy -Scope Process Bypass`, puis relance ;
- `503` : ton service n'est pas encore dans Eureka, attends 30 s ;
- `401` : jeton absent ou expiré (15 min), reprends un `$TOKEN`.

---

## Exercice 2 : lire une configuration centralisée (10 min)

**Pourquoi :** les réglages communs ou modifiables sans recompiler vivent dans `config-repo/`, servis par le Config Server.

1. Dans `config-repo/ms-xxx.yml`, ajoute :
```yaml
rescueops:
  atelier:
    message: "Bonjour depuis le Config Server"
```
2. Vérifie que le Config Server le sert (pas besoin de le redémarrer, il relit le fichier) : http://localhost:8888/ms-xxx/default
3. Dans ton service, ajoute une route (par exemple dans un nouveau `AtelierController`) :

```java
package tn.esprit.rescueops.xxx.web;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AtelierController {

    @Value("${rescueops.atelier.message:valeur locale par défaut}")
    private String message;

    @GetMapping("/api/xxx/atelier/config")
    String config() {
        return message;
    }
}
```
4. **Redémarre ton service** (la config est lue au démarrage), puis :

```powershell
Invoke-RestMethod http://localhost:8080/api/xxx/atelier/config -Headers @{ Authorization = "Bearer $TOKEN" }
```

**Vérification attendue :** `Bonjour depuis le Config Server`.

**Pour aller plus loin :**
- arrête le Config Server (`docker compose stop config-server`), redémarre ton service : il démarre quand même (grâce à `optional:`) et affiche `valeur locale par défaut` ;
- relance-le ensuite : `docker compose start config-server`.

**À retenir :** une valeur de `config-repo/` **remplace** celle de ton `application.yml`. Jamais de mot de passe dans `config-repo/`.

---

## Exercice 3 : suivre ta requête dans les logs (10 min)

**Pourquoi :** avec 7 services, on ne lit plus les logs un par un. Tout arrive dans Grafana, et l'identifiant de corrélation relie les lignes d'une même requête.

1. Ajoute un log dans ta route `ping` :
```java
private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(PingController.class);
// dans la méthode ping :
log.info("Ping reçu pour {}", auth.getToken().getSubject());
```
2. Pour que Grafana voie tes logs, ton service doit tourner **dans Docker**. **Arrête-le dans IntelliJ**, puis :
```powershell
docker compose up -d --build ms-xxx
```
3. Envoie une requête avec **ton** identifiant de corrélation :
```powershell
Invoke-RestMethod http://localhost:8080/api/xxx/ping -Headers @{ Authorization = "Bearer $TOKEN"; "X-Correlation-Id" = "atelier-prenom-001" }
```
4. Grafana → *Dashboards* → *RescueOps* → **Logs centralisés** → champ **Rechercher** : `atelier-prenom-001`.

**Vérification attendue :** 3 lignes pour la même requête :
1. `lb` : la ligne JSON de Nginx (statut, durée, Gateway utilisée) ;
2. `api-gateway-1` ou `-2` : `correlationId=atelier-prenom-001 GET /api/xxx/ping -> 200` ;
3. `ms-xxx` : ta ligne `Ping reçu pour ...`, avec `[atelier-prenom-001]` dans le préfixe.

**À retenir :** tu n'as rien configuré. `rescueops-common` met l'identifiant dans chaque ligne de log, et Alloy lit les logs de tous les conteneurs.

> Sans monitoring : lance ton service dans IntelliJ et cherche `[atelier-prenom-001]` dans sa console.

---

## Exercice 4 : protéger une route par rôle (10 min)

**Pourquoi :** chaque route doit dire **qui** a le droit. Le jeton est vérifié automatiquement ; les rôles, c'est toi qui les déclares.

1. Ajoute dans `AtelierController` :

```java
import org.springframework.security.access.prepost.PreAuthorize;
import tn.esprit.rescueops.common.security.CurrentUser;
import java.util.Map;

@GetMapping("/api/xxx/atelier/reserve")
@PreAuthorize("hasAnyRole('OPERATEUR', 'ADMIN')")   // mets les rôles de TON module
Map<String, Object> reserve() {
    CurrentUser user = CurrentUser.current().orElseThrow();
    return Map.of("bonjour", user.givenName(), "roles", user.roles());
}
```

2. Redémarre ton service (IntelliJ ou `docker compose up -d --build ms-xxx`), puis teste avec **deux comptes** :

```powershell
$OK = .\scripts\get-token.ps1 operateur@rescueops.test
$KO = .\scripts\get-token.ps1 citoyen@rescueops.test
Invoke-RestMethod http://localhost:8080/api/xxx/atelier/reserve -Headers @{ Authorization = "Bearer $OK" }
Invoke-RestMethod http://localhost:8080/api/xxx/atelier/reserve -Headers @{ Authorization = "Bearer $KO" }
```

**Vérification attendue :**
- opérateur : `bonjour : Ines`, avec ses rôles ;
- citoyen : **erreur 403**, corps JSON avec `"code": "ACCES_REFUSE"` et un `correlationId`.

**À retenir :**
- les 8 rôles officiels seulement (liste dans le guide) ;
- l'utilisateur s'identifie par `CurrentUser.current()...keycloakId()` (le `sub`), jamais par son e-mail ;
- les erreurs sont déjà au format JSON commun (`ProblemDetail`) : ne fabrique pas tes propres réponses d'erreur.

---

## Exercice 5 : appeler un autre service avec OpenFeign (10 min)

**Pourquoi :** un service n'accède jamais à la base d'un autre (une base et un compte MySQL par service). Il l'appelle par son API.

1. Crée `UserClient` dans ton service :

```java
package tn.esprit.rescueops.xxx.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

@FeignClient(name = "ms-user")
public interface UserClient {

    @GetMapping("/api/users/{keycloakId}/summary")
    UserSummary summary(@PathVariable String keycloakId);

    record UserSummary(String keycloakId, String displayName, String organisation) {
    }
}
```

2. Utilise-le dans `AtelierController` (injection par le constructeur) :

```java
private final UserClient users;

public AtelierController(UserClient users) {
    this.users = users;
}

@GetMapping("/api/xxx/atelier/qui-suis-je")
UserClient.UserSummary quiSuisJe() {
    return users.summary(CurrentUser.current().orElseThrow().keycloakId());
}
```

3. Le profil d'un utilisateur est créé dans ms-user à sa **première connexion**. Pour un compte qui ne s'est jamais connecté, crée-le une fois :
```powershell
Invoke-RestMethod http://localhost:8080/api/users/me -Headers @{ Authorization = "Bearer $OK" }
```
4. Redémarre ton service, puis :
```powershell
Invoke-RestMethod http://localhost:8080/api/xxx/atelier/qui-suis-je -Headers @{ Authorization = "Bearer $OK" }
```

**Vérification attendue :** `displayName : Ines Gharbi`. Un `404` avec `RESSOURCE_INTROUVABLE` veut dire que le profil n'existe pas encore : refais l'étape 3.

**Exemple complet dans le projet :** `services/ms-hospital/src/main/java/.../client/` (`UserClient` + `AnnuaireUtilisateurs`, qui renvoie « vide » si ms-user ne répond pas, au lieu de faire échouer la requête).

**À retenir :**
- `name = "ms-user"` : l'adresse vient d'Eureka, rien n'est codé en dur ;
- le jeton et le `X-Correlation-Id` sont transmis **automatiquement** (intercepteur de `rescueops-common`) ;
- `@EnableFeignClients` est déjà sur ta classe principale.

**Pour les échanges asynchrones** (un service prévient les autres sans attendre de réponse) : RabbitMQ, avec `RescueOpsEvent.of(...)`. Voir le tableau « Qui parle à qui » du guide et le README de ton service.

---

## Après l'atelier

- **Supprime** le code de l'atelier (`AtelierController`, `UserClient` si tu ne t'en sers pas, la clé `atelier` de `config-repo`) avant ton prochain commit : c'était un exercice.
- Garde les réflexes : `@PreAuthorize` sur chaque route, `CurrentUser` pour l'utilisateur, Feign ou RabbitMQ pour parler aux autres, jamais la base d'un autre service.
- Arrête tout sans perdre les données : `docker compose --profile monitoring stop`.

## Ce que le prof peut te demander (à savoir dire)

| Question | Ta réponse en une phrase |
|---|---|
| Comment ta requête arrive à ton service ? | Nginx → une des 2 Gateways → `lb://ms-xxx` résolu par Eureka → mon service. |
| Où est ta configuration ? | Dans mon `application.yml`, et ce qui est commun ou modifiable dans `config-repo/`, servi par le Config Server. |
| Comment tu sécurises ta route ? | Jeton JWT Keycloak vérifié automatiquement, et `@PreAuthorize` avec les rôles de mon module. |
| Comment tu parles à un autre service ? | OpenFeign par son nom Eureka, ou un événement RabbitMQ ; jamais sa base. |
| Comment tu retrouves une erreur ? | Par le `correlationId` dans Grafana : toutes les lignes de la requête, de Nginx à mon service. |
