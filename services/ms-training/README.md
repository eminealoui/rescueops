# 🚑 ms-training : Module 6, Formations, certifications et simulations

> **Ton guide personnel.** Suis les étapes **dans l'ordre**, sans en sauter.
> Chaque étape dit **quoi faire**, puis **ce que tu dois voir** ✅.
> Si ce que tu vois est différent, **arrête-toi** et va voir la section 🆘 en bas.

---

## 📇 Ta fiche d'identité

| | |
|---|---|
| **Nom du service** (Eureka) | `ms-training` |
| **Port** | `8086` |
| **Adresse de ton API** (via la Gateway) | `http://localhost:8080/api/trainings/...` |
| **Ta base MySQL** | `training_db` (port **3307**) |
| **Compte MySQL** | Utilise la configuration locale; aucun secret ne doit figurer dans cette documentation. |
| **Ton package Java** | `tn.esprit.rescueops.training` |
| **Compte de test** | Utilise un compte Keycloak local ayant le rôle FORMATEUR; le secret reste hors documentation. |

**Ce que fait ton module :**
- BF-16 : créer formations, sessions, inscriptions et prérequis
- BF-17 : évaluer les apprenants et délivrer les certifications valides
- BF-18 : exécuter des scénarios simulés et calculer les résultats

**Classes du diagramme UML :** Formation, SessionFormation, Evaluation, Certification. `scenarioSimulation` et `niveauSimulation` sont des attributs de Formation dans le diagramme officiel. Le modèle d'exécution et de calcul de BF-18 n'y est pas défini.
**Le défi technique :** Scoring des évaluations, gestion des prérequis et validité des certifications.
**Les écrans Angular (plus tard) :** Catalogue ; gestion de sessions ; espace apprenant ; quiz ; simulateur ; certificats.
**Les rôles qui utilisent ton module :** FORMATEUR (formations, sessions, évaluations, certifications) · APPRENANT (s'inscrit, passe les évaluations) · ADMIN

---

## Étape 1 : installer les outils (une seule fois)

Installe Java 21 (Temurin), Docker Desktop, Git, IntelliJ IDEA et Node.js 22. **Maven n'est pas nécessaire.**

Ouvre **PowerShell** et vérifie :

```powershell
java -version
```
```powershell
docker --version
```
```powershell
git --version
```

✅ **Tu dois voir :** `version "21...` pour Java, et un numéro de version pour Docker et Git.

---

## Étape 2 : récupérer le projet

```powershell
git clone https://github.com/eminealoui/rescueops.git
```
```powershell
cd rescueops
```
```powershell
git checkout develop
```

Crée **ta branche** (tu ne travailles jamais directement sur `develop`) :

```powershell
git checkout -b feature/ms-training
```

✅ **Tu dois voir :** `Switched to a new branch 'feature/ms-training'`.

> ⚠️ **À partir d'ici, toutes les commandes se tapent dans le dossier `rescueops`.**

---

## Étape 3 : créer ton fichier de configuration

```powershell
copy .env.example .env
```

✅ **Tu dois voir :** `1 file(s) copied.` Ce fichier contient les mots de passe de **développement**. Il reste sur ton PC et n'est jamais envoyé sur GitHub.

---

## Étape 4 : allumer le socle (Keycloak, Gateway, Eureka, MySQL, RabbitMQ)

1. Lance **Docker Desktop** et attends que la baleine soit verte.
2. Démarre le socle. La première fois, compte 3 à 5 minutes :

```powershell
docker compose -f docker-compose.infra.yml up -d --build
```

3. Vérifie son état :

```powershell
docker compose -f docker-compose.infra.yml ps
```

✅ **Tu dois voir :** 6 lignes (`mysql`, `keycloak`, `rabbitmq`, `discovery-server`, `api-gateway`, `ms-user`), toutes en **`(healthy)`**. Keycloak peut mettre une minute.

> 💡 Les jours suivants : `docker compose -f docker-compose.infra.yml up -d` (sans `--build`).
> Pour éteindre : `docker compose -f docker-compose.infra.yml down`. **Jamais `-v`**, qui efface toutes les données.

---

## Étape 5 : visiter le socle dans ton navigateur

| Ouvre | Identifiants | ✅ Tu dois voir |
|---|---|---|
| http://localhost:8761 | aucun | **Eureka** : la ligne `API-GATEWAY` au statut UP |
| http://localhost:8180 | Identifiants locaux fournis par la configuration, non documentés ici | Keycloak, realm rescueops |
| http://localhost:15672 | Identifiants locaux fournis par la configuration, non documentés ici | RabbitMQ, exchange rescueops.events |

Le message rouge « SELF PRESERVATION MODE IS TURNED OFF » dans Eureka est **normal** en développement.

---

## Étape 6 : compiler tout le projet (une seule fois)

```powershell
.\mvnw.cmd install -DskipTests
```

✅ **Tu dois voir :** `BUILD SUCCESS`. Le premier lancement télécharge Maven et les bibliothèques, ce qui prend quelques minutes.

---

## Étape 7 : ouvrir le projet dans IntelliJ

1. **File → Open** → choisis le dossier `rescueops` (celui qui contient `pom.xml`) → **Open as Project** → **Trust Project**.
2. Attends la fin de l'import Maven (barre de progression en bas).
3. Dans l'arborescence, ouvre `services/ms-training`.

✅ **Tu dois voir :** `services/ms-training/src/main/java/tn/esprit/rescueops/training/TrainingServiceApplication.java`.

---

## Étape 8 : lancer TON service

**Dans IntelliJ (recommandé) :**
1. Ouvre `TrainingServiceApplication.java`.
2. Clique sur la **flèche verte ▶** à gauche de `public class TrainingServiceApplication` → **Modify Run Configuration...**
3. Dans **Active profiles**, écris : `local`. Clique **OK**.
4. Clique sur ▶ **Run**.

**Ou dans un terminal :**

```powershell
.\mvnw.cmd -f services\ms-training spring-boot:run "-Dspring-boot.run.profiles=local"
```

✅ **Tu dois voir**, à la fin des logs : `Started TrainingServiceApplication in ... seconds`.

> ⚠️ Le profil **`local`** est obligatoire : sans lui, la Gateway (dans Docker) ne trouvera pas ton service.

---

## Étape 9 : vérifier que ton service est inscrit dans Eureka

Rafraîchis **http://localhost:8761**.

✅ **Tu dois voir :** une nouvelle ligne **`MS-TRAINING`** au statut **UP**, avec l'adresse `host.docker.internal:8086`.

---

## Étape 10 : appeler ton service à travers la Gateway

Ouvre un **deuxième** terminal PowerShell dans `rescueops`.

**1. Sans badge, la porte est fermée :**

```powershell
curl.exe -i http://localhost:8080/api/trainings/ping
```

✅ **Tu dois voir :** `HTTP/1.1 401` et `"code":"NON_AUTHENTIFIE"`.

**2. Prends un badge (token) avec ton compte de test :**

```powershell
$TOKEN = powershell -ExecutionPolicy Bypass -File .\scripts\get-token.ps1 EMAIL_DU_COMPTE_KEYCLOAK
```

**3. Appelle ton service avec le badge :**

```powershell
curl.exe -H "Authorization: Bearer $TOKEN" http://localhost:8080/api/trainings/ping
```

✅ **Tu dois voir :**

```json
{"service":"ms-training","statut":"UP","utilisateur":"<ton identifiant Keycloak>","roles":["ROLE_FORMATEUR","ROLE_CITOYEN"]}
```

🎉 **Toute la chaîne fonctionne :** Keycloak → Gateway → Eureka → **ton service**. Tu peux commencer à coder.

> Si tu obtiens `503 SERVICE_INDISPONIBLE`, attends 30 secondes et réessaie : la Gateway met sa liste à jour toutes les 30 secondes.

---

## Étape 11 : coder ta première fonctionnalité, couche par couche

On prend l'exemple de **Formation**. Les blocs ci-dessous décrivent la première version V2 de l'exemple. Les migrations exécutées ne se réécrivent pas ; les évolutions utilisent V3 et les suivantes. Les diagrammes officiels ne montrent pas de classe `ScenarioSimulation` séparée.

Tous les fichiers vont dans `services/ms-training/src/main/java/tn/esprit/rescueops/training/`, dans ces dossiers :

```
training/
├── domain/      les entités JPA et les enums
├── repository/  l'accès à la base
├── dto/         ce qui entre et sort de l'API (jamais l'entité !)
├── service/     les règles métier
└── web/         les contrôleurs REST (PingController y est déjà)
```

### 11.1 La table (Flyway)

La migration **V2 est déjà créée et exécutée**. Ne la recrée pas et ne la modifie pas. Les ajouts du module sont dans **`V3__formation_et_sessions.sql`** ; les prochaines évolutions doivent utiliser V4 et les suivantes.

```sql
-- Illustration du schéma V2 déjà appliqué ; ne pas rejouer ni modifier cette migration.
CREATE TABLE formation (
    id          BINARY(16)   NOT NULL PRIMARY KEY,
    prerequis   VARCHAR(500) NOT NULL,
    statut      VARCHAR(30)  NOT NULL,
    cree_par    VARCHAR(36)  NOT NULL,   -- le "sub" Keycloak de l'utilisateur
    cree_le     DATETIME(6)  NOT NULL,
    version     BIGINT       NOT NULL
);
```

> ⚠️ Ne modifie **jamais** un fichier `V...sql` déjà exécuté. Pour changer une table, crée une nouvelle migration `V4__...sql`.
> ⚠️ **Jamais de clé étrangère vers la base d'un autre service.** Stocke seulement l'identifiant (ex. `mission_id BINARY(16)`).

### 11.2 L'enum : `domain/StatutFormation.java`

```java
package tn.esprit.rescueops.training.domain;

public enum StatutFormation {
    BROUILLON, PUBLIEE, ARCHIVEE
}
```

### 11.3 L'entité : `domain/Formation.java`

```java
package tn.esprit.rescueops.training.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "formation")
@Getter
@Setter
public class Formation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "prerequis", nullable = false, length = 500)
    private String prerequis;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private StatutFormation statut;

    @Column(name = "cree_par", nullable = false, length = 36)
    private String creePar;

    @Column(name = "cree_le", nullable = false)
    private Instant creeLe;

    @Version
    private long version;
}
```

### 11.4 Le repository : `repository/FormationRepository.java`

```java
package tn.esprit.rescueops.training.repository;

import tn.esprit.rescueops.training.domain.Formation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface FormationRepository extends JpaRepository<Formation, UUID> {
}
```

### 11.5 Les DTO : `dto/FormationRequest.java` et `dto/FormationResponse.java`

```java
package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record FormationRequest(@NotBlank @Size(max = 500) String prerequis) {
}
```

```java
package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutFormation;

import java.time.Instant;
import java.util.UUID;

public record FormationResponse(UUID id, String prerequis, StatutFormation statut, Instant creeLe) {
}
```

### 11.6 Le service : `service/FormationService.java`

```java
package tn.esprit.rescueops.training.service;

import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.repository.FormationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;

import java.time.Instant;
import java.util.UUID;

@Service
public class FormationService {

    private final FormationRepository repository;

    public FormationService(FormationRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public FormationResponse creer(FormationRequest request) {
        Formation formation = new Formation();
        formation.setPrerequis(request.prerequis());
        formation.setStatut(StatutFormation.BROUILLON);
        formation.setCreePar(CurrentUser.current().orElseThrow().keycloakId());   // identité tirée du TOKEN
        formation.setCreeLe(Instant.now());
        return toResponse(repository.save(formation));
    }

    @Transactional(readOnly = true)
    public FormationResponse trouver(UUID id) {
        return repository.findById(id).map(this::toResponse)
            .orElseThrow(() -> new NotFoundException("Formation introuvable"));   // → 404 automatique
    }

    private FormationResponse toResponse(Formation x) {
        return new FormationResponse(x.getId(), x.getPrerequis(), x.getStatut(), x.getCreeLe());
    }
}
```

### 11.7 Le contrôleur : `web/FormationController.java`

```java
package tn.esprit.rescueops.training.web;

import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.service.FormationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/trainings/formations")
public class FormationController {

    private final FormationService service;

    public FormationController(FormationService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public FormationResponse creer(@Valid @RequestBody FormationRequest request) {
        return service.creer(request);
    }

    @GetMapping("/{id}")
    public FormationResponse trouver(@PathVariable UUID id) {
        return service.trouver(id);
    }
}
```

### 11.8 Relancer et tester

1. **Arrête** ton service (carré rouge ■ dans IntelliJ), puis **relance-le** (▶). Flyway crée ta table au démarrage.
2. Dans le terminal, reprends un badge (il expire après 15 minutes) :

```powershell
$TOKEN = powershell -ExecutionPolicy Bypass -File .\scripts\get-token.ps1 EMAIL_DU_COMPTE_KEYCLOAK
```

   Puis crée ton premier élément :

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8080/api/trainings/formations -Headers @{ Authorization = "Bearer $TOKEN" } -ContentType "application/json; charset=utf-8" -Body '{"prerequis":"Premier essai"}'
```

✅ **Tu dois voir :** un tableau avec les colonnes `id`, `prerequis` (Premier essai), `statut` (BROUILLON) et `creeLe`.

> 💡 Pour envoyer du JSON, utilise `Invoke-RestMethod` plutôt que `curl.exe` : avec PowerShell 5.1, `curl.exe -d` casse le JSON dès qu'il contient une espace.

3. **Teste une erreur**, avec un texte vide :

```powershell
curl.exe -X POST -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{\"prerequis\":\"\"}' http://localhost:8080/api/trainings/formations
```

   ✅ **Tu dois voir :** `"status":400`, `"code":"VALIDATION"` et `"errors":[{"field":"prerequis",...}]`. Tu n'as rien codé pour ça : c'est `rescueops-common` qui le gère.

4. **Regarde ta table :** phpMyAdmin ou IntelliJ Database avec la configuration locale; aucun identifiant ni secret nest inclus ici.
   ✅ **Tu dois voir :** ta ligne dans `formation`, et la table `flyway_schema_history` avec V1 et V2.

5. **Documentation automatique :** ouvre http://localhost:8086/swagger-ui.html.

### État du code dans cette branche

- Formation conserve les requêtes historiques contenant seulement `prerequis` ; `titre`, `scenarioSimulation` et `niveauSimulation` sont acceptés en plus. Les anciennes lignes restent sans titre plutôt que de recevoir une valeur inventée.
- Le catalogue renvoie les formations publiées. Un formateur peut publier une formation.
- Les sessions sont planifiables et consultables. Un apprenant authentifié peut s'inscrire ; l'identité vient du jeton et la capacité est protégée contre les inscriptions concurrentes.
- Routes ajoutées : `GET /api/trainings/formations`, `POST /api/trainings/formations/{id}/publier`, `POST /api/trainings/formations/{id}/sessions`, `GET /api/trainings/formations/{id}/sessions`, `GET /api/trainings/sessions/{id}` et `POST /api/trainings/sessions/{id}/inscriptions`.
- `prerequis` reste un texte descriptif. Une formation peut en plus exiger la certification valide d'une autre formation, contrôlée à l'inscription.
- BF-16, BF-17 et BF-18 sont implémentés dans le backend et dans Angular. Voir « Cycle de vie » à la fin de ce document.

---

## Étape 12 : prévenir les autres modules (RabbitMQ)

Tes événements :
- 📤 `certification.maj` (une certification est délivrée ou expire)
- 📥 aucun pour l'instant

**Publier un événement** (dans ton service, après avoir sauvegardé) :

```java
// champ à ajouter dans ton service :  private final RabbitTemplate rabbitTemplate;   (+ constructeur)
rabbitTemplate.convertAndSend("certification.maj",
        RescueOpsEvent.of("certification.maj", Map.of("formationId", formation.getId().toString())));
```

**Écouter un événement** (une classe `event/...Listener.java`) :

```java
@Configuration
class MessagingConfig {
    @Bean Queue maFile() { return QueueBuilder.durable("ms-training.evenements").build(); }
    @Bean Binding liaison(Queue maFile, TopicExchange rescueOpsEventsExchange) {
        return BindingBuilder.bind(maFile).to(rescueOpsEventsExchange).with("cle.a.ecouter");
    }
}

@Component
class EvenementListener {
    @RabbitListener(queues = "ms-training.evenements")
    void recevoir(RescueOpsEvent<Map<String, Object>> event) {
        // ⚠️ un message peut arriver 2 fois : vérifie event.eventId() avant d'agir
    }
}
```

✅ **Pour vérifier :** dans RabbitMQ (http://localhost:15672), onglet **Queues**, ta file `ms-training.evenements` apparaît.

> ⚠️ Pas de secrets ni de données personnelles inutiles dans un événement : des identifiants suffisent.

---

## Étape 13 : écrire tes tests

Copie le modèle `src/test/java/.../web/PingControllerTest.java`. Pour chaque endpoint, teste au moins :
- **sans token**, la réponse est `401` ;
- **avec un mauvais rôle**, la réponse est `403` ;
- **avec le bon rôle**, la réponse est `200` ou `201` ;
- **avec une donnée invalide**, la réponse est `400` ;
- **pour une ressource absente**, la réponse est `404`.

```powershell
.\mvnw.cmd -f services\ms-training test
```

✅ **Tu dois voir :** `Tests run: ..., Failures: 0, Errors: 0` puis `BUILD SUCCESS`.

---

## Étape 14 : partager ton travail

```powershell
git add services/ms-training
```
```powershell
git commit -m "feat(training): création de Formation"
```
```powershell
git push -u origin feature/ms-training
```

Puis, sur GitHub, clique **Compare & pull request** et choisis la base **`develop`**. Un membre de l'équipe relit, puis on fusionne.

✅ **Tu dois voir :** ta Pull Request ouverte vers `develop`.

---

## 📏 Les règles d'or

| ✅ À faire | ❌ Interdit |
|---|---|
| Tout coder dans `services/ms-training` | Modifier la Gateway, `rescueops-common`, le realm ou le docker-compose sans l'accord de l'équipe |
| Garder le port `8086`, le nom `ms-training` et le préfixe `/api/trainings` | Changer le port ou le nom (la Gateway ne te trouverait plus) |
| `@PreAuthorize("hasRole('...')")` avec les 8 rôles officiels | Inventer un rôle |
| Identifier l'utilisateur avec `CurrentUser.current()` | Croire un identifiant envoyé par le navigateur |
| Exposer des DTO | Renvoyer une entité JPA |
| Lever `NotFoundException` (404), `ConflictException` (409), `BusinessRuleException` (422) | Renvoyer des messages d'erreur faits maison |
| Créer les tables avec Flyway (`V2__`, `V3__`...) | `ddl-auto: update`, ou modifier un `V...sql` déjà exécuté |
| Appeler un autre service par son API ou écouter ses événements | Lire la base d'un autre service |

Les 8 rôles : `CITOYEN`, `OPERATEUR`, `GESTIONNAIRE_RESSOURCES`, `AMBULANCIER`, `COORDINATEUR_HOSPITALIER`, `FORMATEUR`, `APPRENANT`, `ADMIN`.

---

## 🆘 Dépannage

| Ce que tu vois | Solution |
|---|---|
| `docker-compose.infra.yml: The system cannot find the file` | Tu n'es pas dans le dossier `rescueops` : `cd` dedans. |
| Un service reste en `starting` ou `unhealthy` | Attends 1 à 2 minutes, puis `docker compose -f docker-compose.infra.yml logs <service>`. |
| `Communications link failure` au démarrage du service | Le socle n'est pas lancé (étape 4), ou tu utilises le port 3306 au lieu de **3307**. |
| `Validate failed: Migration checksum mismatch` | Tu as modifié un `V...sql` déjà exécuté : remets-le comme avant et crée un nouveau fichier. |
| `Schema-validation: missing table` | La table n'existe pas dans ta migration, ou son nom diffère de `@Table(name = ...)`. |
| La Gateway répond `503` pour ton service | Le service n'est pas UP dans Eureka, ou il est lancé **sans** le profil `local`. Attends 30 s. |
| `401` avec un token | Le token a expiré (15 min) : reprends-en un (étape 10). |
| `403 ACCES_REFUSE` | Ton compte n'a pas le rôle exigé par `@PreAuthorize`. |
| `Port 8086 was already in use` | Ton service tourne déjà : arrête l'autre instance. |
| Erreurs rouges dans IntelliJ | Panneau Maven → **Reload All Maven Projects**. |

Bloqué ? Envoie à l'équipe la commande lancée, la **dernière ligne d'erreur**, et le `correlationId` si la réponse en contient un.

---

## Règles documentées pour BF-16 et BF-17

### BF-16 : prérequis descriptifs

Le champ `Formation.prerequis` reste une description textuelle. Le dossier technique et les diagrammes ne définissent ni référentiel de qualifications, ni preuve qu'un apprenant possède une qualification, ni règle de refus d'inscription. Ce texte n'est donc pas contrôlé. Le contrôle automatique porte sur le champ facultatif `prerequisFormationId`, décrit dans « Cycle de vie ».

### BF-17 : contrats issus des documents

Le diagramme UML définit `Evaluation(id, scoreMinimal, corriger())` et `Certification(id, titulaireUserId, valideJusquAu, estValide())`. Une formation est reliée à au moins une évaluation et une évaluation peut produire plusieurs certifications. Le dossier technique prévoit les contrats d'évaluation et de certification ainsi que `certification.maj` vers l'audit.

Le dossier emploie `/api/training`, tandis que le service actif et la Gateway utilisent `/api/trainings`. Les routes BF-17 conservent le préfixe pluriel imposé pour cette branche; la Gateway n'est pas modifiée. Les équipes relèvent de MS2 (`ms-resource`), pas d'un service `ms-team`.

### BF-17 : choix d'implémentation complémentaires

Les règles de cette section complètent le cahier des charges; elles ne sont pas présentées comme des exigences du dossier technique.

- Une évaluation est un QCM à choix unique. La création est réservée à `FORMATEUR` et `ADMIN`; chaque question doit avoir au moins deux propositions et exactement une réponse correcte.
- Le score est calculé côté serveur sur 100, avec pondération égale par question et arrondi à deux décimales (`HALF_UP`). Une réponse est exigée pour chaque question. Une tentative est réussie lorsque le score est supérieur ou égal au seuil.
- Le corps de soumission n'accepte que des couples question/proposition; un score client est ignoré par le DTO et ne détermine jamais le résultat. Les DTO d'évaluation ne renvoient pas le corrigé.
- Les tentatives, réponses, scores et réussites sont persistés. Le formateur peut fixer une limite avec `tentativesMax`; sans valeur, les tentatives sont illimitées.
- L'identité du participant provient du sujet du jeton Keycloak. Il doit être inscrit à une session de la formation pour passer le QCM.
- Une certification est créée par un `FORMATEUR` ou un `ADMIN` uniquement après réussite. Sa date d'émission est produite par le serveur en UTC; son expiration est fournie à la création et ne peut pas précéder la date de délivrance.
- La validité est calculée en date UTC et inclut `valideJusquAu`. Une certification valide existante bloque un doublon pour le même titulaire et la même évaluation; une nouvelle certification peut être créée après expiration si les autres conditions sont remplies.
- L'endpoint de vérification utilise les rôles officiels `GESTIONNAIRE_RESSOURCES` et `ADMIN`. Le dépôt ne définit pas d'identité technique autorisée pour l'appel MS2; aucune identité, aucun rôle Keycloak ni changement de realm n'est inventé.
- La délivrance écrit une entrée d'outbox dans la même transaction que la certification. Le publisher envoie ensuite l'événement sur `rescueops.events`, routing key `certification.maj`, après confirmation broker et marquage fiable. Un balayage toutes les 60 secondes crée au plus un événement `EXPIREE` par certification expirée; la contrainte d'unicité outbox empêche de créer plusieurs événements du même type. Une panne de publication laisse l'entrée en attente, avec le même `eventId` lors d'une nouvelle tentative.

Routes exposées :

| Méthode et route | Rôles | Fonction |
|---|---|---|
| `POST /api/trainings/formations/{formationId}/evaluations` | FORMATEUR, ADMIN | Créer une évaluation QCM |
| `GET /api/trainings/formations/{formationId}/evaluations` | APPRENANT, FORMATEUR, ADMIN | Lister les QCM sans corrigé |
| `GET /api/trainings/evaluations/{id}` | APPRENANT, FORMATEUR, ADMIN | Consulter un QCM sans corrigé |
| `POST /api/trainings/evaluations/{id}/passer` | APPRENANT | Soumettre les réponses |
| `POST /api/trainings/certifications` | FORMATEUR, ADMIN | Délivrer une certification après réussite |
| `GET /api/trainings/certifications/valides?userId=...` | GESTIONNAIRE_RESSOURCES, ADMIN | Consulter les certifications valides |

### Ambiguïtés et limites conservées

1. Le diagramme UML exige au moins une évaluation par formation, alors que BF-16 permet actuellement la publication d'une formation sans évaluation. Le parcours de publication BF-16 reste inchangé; la cardinalité UML n'est donc pas contrôlée lors de la publication en attendant la décision de produit demandée séparément.
2. Le dossier ne définit pas l'identité technique employée par MS2 pour vérifier le chef d'équipe. L'endpoint REST utilisateur est prêt, mais l'appel service-à-service authentifié reste bloqué par l'absence de contrat officiel.
3. Le dossier donne le préfixe singulier `/api/training`; le préfixe pluriel est maintenu conformément au contrat actif de la Gateway et à la demande explicite de ne pas modifier celle-ci.

## BF-18 : simulations (backend)

### Documents officiels et choix validés

Le dossier technique attribue les simulations à MS6. Le diagramme de cas
d’utilisation permet à l’APPRENANT de passer une simulation authentifiée. Le
diagramme de classes ne donne que `Formation.scenarioSimulation` et
`Formation.niveauSimulation`; il ne définit pas le format des scénarios, leurs
actions, le calcul du score, les tentatives, les routes ou l’historique.

Les règles suivantes complètent les documents officiels et ont été validées
pour BF-18 : plusieurs scénarios par formation, étapes linéaires avec au moins
deux actions chacune, inscription préalable à une session, tentatives
illimitées historisées, score backend sur 100 arrondi à deux décimales
(`HALF_UP`), aucun seuil, aucune certification automatique et aucun nouvel
événement RabbitMQ. Les champs de simulation existants dans `Formation` restent
inchangés, sans conversion automatique.

### Modèle et révisions

La migration additive V5 crée les cinq tables suivantes :

| Entité | Table | Règles principales |
|---|---|---|
| `ScenarioSimulation` | `simulation_scenario` | Révision d’un scénario logique rattaché à une formation; un brouillon et une révision active au maximum. |
| `SituationSimulation` | `simulation_situation` | Ordre unique par révision; `pointsMax` de 1 à 100. |
| `ActionSimulation` | `simulation_action` | Ordre unique par situation; points de 0 à 100 et au plus `pointsMax`. |
| `ExecutionSimulation` | `simulation_execution` | Tentative, apprenant issu du token, révision utilisée, état et score calculé. |
| `ReponseSimulation` | `simulation_reponse` | Une réponse par étape; l’action et la situation appartiennent à la même révision que l’exécution. |

Les UUID sont stockés en `BINARY(16)` et les dates en `DATETIME(6)` UTC. Les
clés étrangères composites empêchent de lier une réponse à l’action d’une
autre situation ou révision. Les contraintes d’unicité générées dans V5
empêchent deux brouillons ou deux révisions actives du même scénario.

Un brouillon peut être modifié et incomplet. Sa publication requiert au moins
une situation et deux actions par situation. Une révision publiée est
immuable; `PUT .../{scenarioKey}/brouillon` crée la suivante. La publication
archive l’ancienne révision active dans la même transaction. Une exécution en
cours conserve sa révision et peut se terminer après son archivage.

Le score est calculé à la fin :

```text
score = HALF_UP_2(100 × somme(points obtenus) / somme(pointsMax))
```

La soumission du client ne contient que `situationId` et `actionId`. Les
identifiants, points, feedbacks et scores des actions ne sont pas exposés dans
les DTO apprenant avant la soumission. Les réponses concurrentes sont
sérialisées par verrou sur l’exécution et protégées par les contraintes SQL;
un doublon renvoie HTTP 409.

### Endpoints et rôles

Tous les endpoints gardent le préfixe `/api/trainings`. Le formateur est limité
aux formations dont `Formation.creePar` correspond à son sujet Keycloak.

| Méthode et route | Rôles | Contrat |
|---|---|---|
| `POST /api/trainings/formations/{formationId}/simulations` | FORMATEUR propriétaire, ADMIN | Créer un brouillon; 201. |
| `PUT /api/trainings/simulations/{scenarioKey}/brouillon` | FORMATEUR propriétaire, ADMIN | Enregistrer le brouillon ou ouvrir la prochaine révision. |
| `POST /api/trainings/simulations/{scenarioKey}/publier` | FORMATEUR propriétaire, ADMIN | Valider et publier la révision. |
| `GET /api/trainings/formations/{formationId}/simulations` | APPRENANT, FORMATEUR propriétaire, ADMIN | L’apprenant voit les scénarios publiés; les gestionnaires voient les révisions. |
| `GET /api/trainings/simulations/{scenarioRevisionId}` | APPRENANT, FORMATEUR propriétaire, ADMIN | DTO d’exécution sans corrigé ou DTO de gestion. |
| `POST /api/trainings/simulations/{scenarioRevisionId}/executions` | APPRENANT | Vérifier publication et inscription, démarrer une tentative. |
| `POST /api/trainings/simulations/executions/{executionId}/reponses` | APPRENANT propriétaire | Répondre à l’étape courante. |
| `GET /api/trainings/simulations/executions/{executionId}` | APPRENANT propriétaire, FORMATEUR propriétaire, ADMIN | Consulter une exécution autorisée. |
| `GET /api/trainings/simulations/executions/{executionId}/reprise` | APPRENANT propriétaire | Relire la révision d’origine d’une tentative en cours, même archivée, sans points ni corrigé. |
| `GET /api/trainings/me/simulations?page=0&size=20` | APPRENANT | Historique personnel, taille maximale 100. |
| `GET /api/trainings/formations/{formationId}/simulations/executions?page=0&size=20` | FORMATEUR propriétaire, ADMIN | Résultats de formation, taille maximale 100. |

Les historiques sont triés par date de début décroissante puis par ID
décroissant. Les erreurs métier utilisent `rescueops-common` : 400 requête
invalide, 401 token absent, 403 rôle/propriété refusé, 404 ressource absente,
409 doublon ou conflit, 422 règle métier non satisfaite.

### Modèles JSON pour le futur frontend

Création et remplacement utilisent ce modèle. Un brouillon peut être incomplet;
la publication échoue en 422 tant qu’une situation n’a pas deux actions.

```json
{
  "titre": "Intervention en zone inondée",
  "description": "Choisir les premières mesures de sécurité.",
  "niveau": 2,
  "situations": [
    {
      "titre": "Arrivée sur les lieux",
      "consigne": "L'eau monte autour du bâtiment.",
      "pointsMax": 10,
      "actions": [
        { "libelle": "Évaluer le courant", "feedback": "Bon choix.", "points": 10 },
        { "libelle": "Entrer immédiatement", "feedback": "Risque de mise en danger.", "points": 0 }
      ]
    }
  ]
}
```

Le démarrage retourne `executionId`, l’état et la première situation. Chaque
action présentée à l’apprenant ne contient que son `id`, son `ordre` et son
`libelle`. Pour répondre :

```json
{ "situationId": "<uuid-situation-courante>", "actionId": "<uuid-action-de-cette-situation>" }
```

Le serveur ignore tout champ client supplémentaire comme `userId`, `points`
ou `scoreSur100`; aucun de ces champs ne fait partie du DTO d’entrée. Après une
réponse, l’API peut retourner le feedback du choix enregistré et l’étape
suivante. À la dernière étape, elle retourne le score. `GET .../executions/{id}`
et les routes d’historique renvoient les réponses déjà enregistrées.

Exemple du démarrage (les actions ne contiennent aucun point ni feedback) :

```json
{
  "executionId": "<uuid-execution>",
  "scenarioRevisionId": "<uuid-revision>",
  "statut": "EN_COURS",
  "situationCourante": {
    "id": "<uuid-situation>",
    "ordre": 1,
    "titre": "Arrivée sur les lieux",
    "consigne": "L'eau monte autour du bâtiment.",
    "actions": [
      { "id": "<uuid-action-1>", "ordre": 1, "libelle": "Évaluer le courant" },
      { "id": "<uuid-action-2>", "ordre": 2, "libelle": "Entrer immédiatement" }
    ]
  },
  "pointsObtenusPourEtapePrecedente": null,
  "feedbackEtapePrecedente": null,
  "scoreSur100": null,
  "commenceeLe": "2026-12-01T15:00:00Z",
  "termineeLe": null
}
```

Une réponse intermédiaire retourne l’étape suivante dans `situationCourante`,
ainsi que `pointsObtenusPourEtapePrecedente` et `feedbackEtapePrecedente` pour
le choix déjà soumis. La réponse finale conserve ces deux champs, met
`situationCourante` à `null` et fournit `scoreSur100` et `termineeLe`.
L’historique est une enveloppe paginée `content`, `page`, `size`,
`totalElements`, `totalPages`, `first`, `last`; chaque élément contient la
révision, le statut, le score et les réponses de l’exécution.

Pour reprendre, le client lit les réponses dans le détail de l’exécution, puis
demande sa révision d’origine via `/reprise`. Le serveur déduit cette révision
de la tentative, sans créer d’exécution ni modifier de résultat. Il refuse la
reprise d’une tentative étrangère (403) ou terminée (409). La consultation
générale côté apprenant et le démarrage restent limités aux révisions publiées.

Swagger décrit les onze contrats via `@Operation` et `@ApiResponse`. Le modèle
complet, la séparation exigences/choix et les décisions encore ouvertes sont
détaillés dans [proposition-architecture-bf18.md](proposition-architecture-bf18.md).
Les résultats d’exécution et le statut V5 sont consignés dans
`rapport-validation.txt`.


## API d'historique pour le frontend Angular

Les routes suivantes utilisent les données déjà stockées dans `training_db`.
Elles n'appellent pas ms-user ni un autre microservice. Les valeurs sous
`/me` sont toujours déterminées par le sujet du JWT via `CurrentUser`; aucun
identifiant de titulaire ou d'apprenant n'est accepté en paramètre.

| Méthode et route | Rôles et portée | Paramètres | Réponse |
|---|---|---|---|
| `GET /api/trainings/formations/gestion` | FORMATEUR : ses formations, y compris brouillons; ADMIN : toutes | `page=0`, `size=20` | `TrainingPageResponse<FormationResponse>` |
| `GET /api/trainings/me/inscriptions` | APPRENANT : ses inscriptions uniquement | `page=0`, `size=20` | `TrainingPageResponse<InscriptionHistoriqueResponse>` |
| `GET /api/trainings/me/evaluations` | APPRENANT : ses tentatives uniquement | `page=0`, `size=20` | `TrainingPageResponse<TentativeEvaluationHistoriqueResponse>` |
| `GET /api/trainings/evaluations/{evaluationId}/resultats` | FORMATEUR propriétaire de la formation ou ADMIN | `page=0`, `size=20` | `TrainingPageResponse<EvaluationResultatResponse>` |
| `GET /api/trainings/me/certifications` | APPRENANT : ses certifications valides et expirées | `page=0`, `size=20` | `TrainingPageResponse<CertificationResponse>` |
| `GET /api/trainings/formations/{formationId}/certifications` | FORMATEUR propriétaire de la formation ou ADMIN | `page=0`, `size=20` | `TrainingPageResponse<CertificationResponse>` |

Chaque historique accepte `page >= 0` et `1 <= size <= 100` (valeurs par
défaut 0 et 20). Le tri est stable : date de création ou de soumission
décroissante, puis UUID décroissant. Une taille ou une page invalide donne 400;
un JWT absent ou invalide donne 401; un rôle ou une propriété refusée donne
403; une évaluation ou formation inconnue donne 404. Ces routes GET ne
produisent pas de 409 ni de 422.

Exemple d'enveloppe :

```json
{
  "content": [],
  "page": 0,
  "size": 20,
  "totalElements": 0,
  "totalPages": 0,
  "first": true,
  "last": true
}
```

Les éléments d'inscription contiennent `inscriptionId`, `sessionId`,
`formationId`, `formationTitre`, `prerequis`, `dateDebut`, `capacite` et
`inscritLe`. L'historique QCM contient `id`, `evaluationId`, `formationId`,
`formationTitre`, `scoreMinimal`, `scoreSur100`, `reussie` et `soumiseLe`;
il ne contient pas les réponses ni le corrigé. Les résultats visibles au
formateur propriétaire ou à ADMIN contiennent `id`, `evaluationId`,
`apprenantUserId`, `scoreSur100`, `reussie` et `soumiseLe`, afin de
sélectionner une tentative réussie pour la route de délivrance existante.

Les réponses de certification réutilisent `CertificationResponse` :
`id`, `evaluationId`, `formationId`, `titulaireUserId`, `dateDelivrance`,
`valideJusquAu` (date ISO) et `valide` (calculé en UTC). La route
`GET /api/trainings/certifications/valides?userId=...` reste disponible sans
changement pour GESTIONNAIRE_RESSOURCES et ADMIN.

Les six API complémentaires sont présentes dans Swagger. Les contrôles de propriété BF-16/BF-17 sont implémentés et couverts par les tests d’intégration.
## Autorisations de propriété BF-16/BF-17 — validation du 5 décembre 2026

Les écritures et consultations de brouillons utilisent `CurrentUser` et
`Formation.creePar` :

- Le FORMATEUR propriétaire ou ADMIN peut publier une formation, créer une
  session ou un QCM, et délivrer une certification pour une évaluation de cette
  formation.
- Le FORMATEUR non propriétaire reçoit 403 pour ces opérations et pour les
  résultats ou certifications d’une formation hors de son périmètre.
- Le propriétaire et ADMIN peuvent consulter les brouillons et leurs ressources
  associées. Un brouillon demandé par un autre utilisateur est masqué en 404.
  Les droits de lecture des formations publiées restent ceux des contrats
  existants.
- Un APPRENANT ne peut pas créer une inscription ni passer un QCM si la
  formation n’est pas publiée : le backend retourne 422 `FORMATION_NON_PUBLIEE`.
- Pour un JWT qui porte aussi APPRENANT, ADMIN garde la portée ADMIN et ne reçoit
  pas le refus réservé aux actions apprenant sur une formation non publiée.
- Les historiques personnels sont filtrés par le sujet JWT. La route
  `GET /api/trainings/certifications/valides?userId=...` garde son contrat
  GESTIONNAIRE_RESSOURCES/ADMIN.

Les URL et DTO ne changent pas. BF-18, les événements `certification.maj`, les
migrations V1 à V5 et les contrats d’authentification inter-services ne sont pas
modifiés par cette étape. Aucun appel à `ms-user` n’est ajouté.

## Tableau de bord statistique (phase 7.2.B, backend)

`GET /api/trainings/statistiques?du=AAAA-MM-JJ&au=AAAA-MM-JJ&formationId=<uuid>&page=0&size=20`

Rôles : `FORMATEUR` (formations dont `Formation.creePar` est égal, octet par octet, au sujet du JWT) et `ADMIN`
(toutes les formations, prioritaire si le jeton porte plusieurs rôles). 401 sans jeton, 403 pour un autre rôle,
404 identique (`RESSOURCE_INTROUVABLE`) pour une formation inexistante ou hors périmètre. Tous les paramètres sont
facultatifs. La Gateway n'est pas modifiée.

### Période et séries

- `du` et `au` sont des dates civiles UTC inclusives, converties en intervalle semi-ouvert
  `[du 00:00:00Z ; au+1 00:00:00Z[`. Sans `au` : date UTC du calcul. Sans `du` : 30 jours se terminant à `au`.
- `du > au` donne 400 `PERIODE_INVALIDE`; plus de 366 jours donne 400 `PERIODE_TROP_LONGUE`; une date ou un UUID mal
  formé donne 400 `REQUETE_ILLISIBLE`; `page >= 0` et `1 <= size <= 100`, sinon 400.
- Série journalière jusqu'à 31 jours inclus; au-delà, semaines ISO du lundi au dimanche, la première et la dernière
  étant tronquées aux bornes. Chaque point porte `debut` et `fin` (inclus); les intervalles sans donnée sont présents.

### Règles de calcul

| Indicateur | Population et horodatage |
|---|---|
| Formations par statut | Stock courant (`BROUILLON`, `PUBLIEE`, `ARCHIVEE`); aucun historique de publication n'est reconstruit. |
| Formations créées | `creeLe` dans la période. |
| Sessions, places, remplissage | Sessions dont `dateDebut` est dans la période, y compris sans inscrit; capacité comptée une fois par session; `tauxRemplissage = 100 × inscriptions de ces sessions / capacités`. |
| Inscriptions, apprenants distincts | `inscritLe` dans la période; un apprenant inscrit à plusieurs sessions compte une fois. |
| QCM | Tentatives dont `soumiseLe` est dans la période; taux de réussite selon `reussie`; score moyen par tentative (score sur 100 existant). |
| Certifications délivrées | `dateDelivrance` dans la période; un renouvellement est une nouvelle délivrance. |
| Certifications valides | Stock à la date UTC du calcul, `valideJusquAu` inclus, indépendant de la période. |
| Simulations | Démarrages selon `commenceeLe`; achèvements (`TERMINEE`) selon `termineeLe`; score moyen des exécutions terminées dans la période; révisions archivées comprises. Aucun taux d'achèvement n'est calculé. |

`inscription_session` n'a pas de colonne de statut : toutes les inscriptions existantes sont retenues, et le
remplissage d'une session compte ses inscriptions à la date du calcul. Une inscription n'est pas une présence
effective. Les compteurs vides valent 0; un taux ou une moyenne sans dénominateur vaut `null`. Les taux et moyennes
sont arrondis à deux décimales (`HALF_UP`). Les QCM, certifications et révisions de simulation sont rattachés au
propriétaire par leur formation racine. Aucun identifiant d'apprenant ou de titulaire n'est renvoyé.

### Réponse

`perimetre` (`portee`, `formationId`), `periode` (`du`, `au`, `debutInclus`, `finExclue`, `nombreJours`,
`granularite`), `calculeLe`, `indicateurs` (`formations`, `sessions`, `inscriptions`, `qcm`, `certifications`,
`simulations`), `series` et `formations`, enveloppe `TrainingPageResponse` du détail par formation (création
décroissante, puis id). Les indicateurs et séries portent sur tout le périmètre filtré, indépendamment de la page.

### Implémentation

Les agrégats sont calculés par MySQL dans `StatistiquesRepository`, une requête par famille de données, sans jointure
multiplicatrice : seules les relations « plusieurs vers un » sont jointes et le nombre d'inscrits d'une session est
une sous-requête corrélée. Les filtres portent directement sur les colonnes horodatées. Le détail agrège en lot les
formations de la page (`IN`). Toutes les lectures partagent une transaction en lecture seule `REPEATABLE READ`.
Mesure sur MySQL 8.4 (Testcontainers) : 25 requêtes `SELECT` par appel, identiques pour `size=1`, `size=50` et un
filtre de formation. Aucune migration ni aucun index n'est ajouté.

Index potentiellement utiles, à valider par `EXPLAIN` sur un volume représentatif avant toute migration :
`formation (cree_par, cree_le)`, `inscription_session (inscrit_le)`, `evaluation_attempt (evaluation_id, soumise_le)`,
`certification (evaluation_id, date_delivrance)`, `certification (evaluation_id, valide_jusqu_au)`,
`simulation_execution (scenario_revision_id, terminee_le)` et `session_formation (date_debut)` pour le périmètre ADMIN.

## Cycle de vie des formations, sessions, QCM et certifications

La migration `V7__cycle_de_vie_formations.sql` ajoute les colonnes nécessaires sans modifier les données existantes, hormis la numérotation des certifications déjà délivrées. Toutes les routes commencent par `/api/trainings`. Un formateur n'agit que sur ses formations; un ADMIN sur toutes.

| Route | Rôles | Fonction |
|---|---|---|
| `PUT /formations/{id}` | FORMATEUR, ADMIN | Modifier une formation non archivée |
| `POST /formations/{id}/archiver` | FORMATEUR, ADMIN | Retirer du catalogue; l'historique est conservé |
| `POST /formations/{id}/publier` | FORMATEUR, ADMIN | Publier un brouillon ou réactiver une archive; un titre est obligatoire |
| `PUT /sessions/{id}` | FORMATEUR, ADMIN | Modifier une session non commencée |
| `POST /sessions/{id}/annuler` | FORMATEUR, ADMIN | Annuler une session; elle reste visible |
| `DELETE /sessions/{id}/inscriptions/me` | APPRENANT | Se désinscrire avant le début |
| `GET /evaluations/{id}/gestion` | FORMATEUR, ADMIN | QCM avec corrigé et nombre de tentatives |
| `PUT /evaluations/{id}` | FORMATEUR, ADMIN | Modifier un QCM jamais passé |
| `POST /evaluations/{id}/desactiver` et `/activer` | FORMATEUR, ADMIN | Retirer ou remettre un QCM |
| `POST /certifications/{id}/revoquer` | FORMATEUR, ADMIN | Révoquer avec un motif obligatoire |
| `GET /certifications/verification?numero=CERT-2026-00042` | FORMATEUR, GESTIONNAIRE_RESSOURCES, ADMIN; APPRENANT pour ses certificats | Vérifier un certificat par son numéro |

Principales règles refusées avec un code métier : date de session passée, fin avant le début, capacité inférieure au nombre d'inscrits, inscription à une session commencée ou annulée, prérequis non certifié ou circulaire, tentatives épuisées, seconde révocation. Le PDF d'une certification révoquée n'est plus délivré.

L'événement `certification.maj` existe aussi avec le statut `REVOQUEE`. Chaque événement est publié dans sa propre transaction. Un message que RabbitMQ ne peut router vers aucune file est journalisé puis marqué publié, afin de ne pas bloquer les suivants; une vraie panne du broker le laisse en attente.

Configuration locale : les noms affichés viennent de ms-user à travers la Gateway. Si elle n'écoute pas sur 8080, renseigner `GATEWAY_HOST_PORT` ou `RESCUEOPS_TRAINING_MS_USER_BASE_URL` au lancement de ms-training.

Choix conservés : un QCM échoué compte comme une étape réalisée dans la progression, et une formation peut être publiée sans QCM.

Un jeu de démonstration est disponible dans [demo-data](demo-data/README.md).
