# Tester tous les microservices avec Swagger

Swagger : **https://localhost:8443/swagger-ui.html** (toutes les requêtes passent par Nginx → Gateway → service).

## 1. Récupérer un jeton

Le jeton se récupère dans **PowerShell**, à la racine du projet. Le script utilise le mot de passe des comptes de démo.

```powershell
.\scripts\get-token.ps1 operateur@rescueops.test | Set-Clipboard
```

Le jeton est copié dans le presse-papiers. Dans Swagger :

1. **Authorize** 🔓 → coller dans **Value** (sans écrire « Bearer ») → **Authorize** → **Close**.
2. Le cadenas devient fermé 🔒.

Le jeton dure **15 minutes**. Une réponse **401** veut dire qu'il faut relancer la commande.
En changeant de service (*Select a definition*), Swagger recharge la page : refaire **Authorize**.

| Compte (`…@rescueops.test`) | Personne | Services à tester |
|---|---|---|
| `citoyen` | Sami Trabelsi | ms-user (`/me`), ms-emergency (déclarer) |
| `operateur` | Ines Gharbi | ms-emergency, ms-dispatch, ms-notification |
| `gestionnaire` | Karim Jaziri | ms-resource |
| `ambulancier` | Walid Haddad | ms-intervention |
| `coordinateur` | Meriem Ben Salah | ms-hospital |
| `formateur` | Nadia Mansour | ms-training (gestion, statistiques) |
| `apprenant` | Youssef Chaabane | ms-training (`/me/...`) |
| `admin` | Leila Bouzid | ms-user (liste, demandes de rôle), ms-dispatch (`/admin`) |

## 2. Règle importante : le paramètre `pageable`

Sur certaines routes, Swagger pré-remplit `pageable` avec :
`{ "page": 0, "size": 1, "sort": [ "string" ] }`.
Il envoie alors `sort=string`, et le service répond **500**. Remplacez toujours par :

```json
{ "page": 0, "size": 10 }
```

## 3. Ce qu'il faut écrire, service par service

Les identifiants ci-dessous sont de **vraies données de démo**. Tous ces tests ont été vérifiés (réponse 200).
Les routes marquées 🟢 **ne modifient rien**. Celles marquées 🟠 **créent ou changent des données**.

### ms-user — compte `citoyen`, puis `admin`

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/users/me` | rien |
| 🟢 `GET /api/users/me/role-requests` | rien |
| 🟢 `GET /api/users` *(admin)* | rien |
| 🟢 `GET /api/users/role-requests` *(admin)* | `pageable` → `{ "page": 0, "size": 10 }` si demandé |
| 🟠 `POST /api/users/me/role-requests` | corps ci-dessous |

```json
{ "role": "APPRENANT", "organisation": "SAMU Tunis", "motif": "Test Swagger" }
```

### ms-emergency — compte `operateur`

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/emergencies` | `statut` = `EN_COURS`, `page` = `0`, `size` = `5` (tout est facultatif) |
| 🟢 `GET /api/emergencies/{id}/suivi` | `id` = `11029972-bd32-489c-8ec1-742c6b0d16e2` |
| 🟢 `POST /api/emergencies/simuler-priorite` | corps ci-dessous (calcule le score **sans rien enregistrer**) |
| 🟠 `POST /api/emergencies` *(compte `citoyen`)* | corps ci-dessous (déclare un vrai incident) |

```json
{ "type": "ACCIDENT_ROUTIER", "gravite": "GRAVE", "nombreVictimes": 2,
  "dangerImmediat": true, "personnesVulnerables": false }
```
→ réponse attendue : `score 65`, `priorite HAUTE`, avec l'explication du calcul.

```json
{ "titre": "Test Swagger - chute", "description": "Personne tombée dans la rue, consciente.",
  "type": "URGENCE_MEDICALE", "adresse": "Avenue Habib Bourguiba, Tunis",
  "latitude": 36.8008, "longitude": 10.1800, "nombreVictimes": 1 }
```
Valeurs possibles de `type` : `ACCIDENT_ROUTIER`, `INCENDIE`, `URGENCE_MEDICALE`, `CATASTROPHE_NATURELLE`, `AGRESSION`, `INTOXICATION`, `AUTRE`.

### ms-dispatch — compte `operateur` (admin pour `/admin/...`)

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/dispatch/affectations` | rien |
| 🟢 `GET /api/dispatch/affectations/incident/{incidentId}` | `incidentId` = `3ea2289e-00f9-4331-bdc4-594fb05e8852` |
| 🟢 `GET /api/dispatch/recommandations/{incidentId}` | même `incidentId` → ambulances classées par score |
| 🟢 `GET /api/dispatch/admin/statistiques` *(admin)* | rien |

### ms-resource — compte `gestionnaire`

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/resources/ambulances` | rien |
| 🟢 `GET /api/resources/ambulances/disponibles` | rien |
| 🟢 `GET /api/resources/disponibilites` | rien |
| 🟢 `GET /api/resources/equipes` | rien |
| 🟢 `GET /api/resources/equipements` | rien |
| 🟢 `GET /api/resources/maintenances` | rien |

### ms-intervention — compte `ambulancier`

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/interventions/missions` | `pageable` → `{ "page": 0, "size": 10 }` ⚠️ |
| 🟢 `GET /api/interventions/missions/{id}/historique` | `id` = `a93bf0ad-7372-4cb9-bfeb-1bcd3e3a58e5` |
| 🟢 `GET /api/interventions/missions/{missionId}/rapport` | `missionId` = `a93bf0ad-7372-4cb9-bfeb-1bcd3e3a58e5` |
| 🟢 `GET /api/interventions/rapports` | `pageable` → `{ "page": 0, "size": 10 }` (ambulancier ou admin seulement) |

### ms-hospital — compte `coordinateur`

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/hospitals` | rien |
| 🟢 `GET /api/hospitals/capacities` | rien |
| 🟢 `GET /api/hospitals/{id}` | `id` = `4e33815d-e5af-11f1-bca3-9e9a7f223b31` (CHU Charles Nicolle) |
| 🟢 `GET /api/hospitals/compatible` | `specialite` = `CARDIOLOGIE`, `gravite` = `CRITIQUE`, `lat` = `36.80`, `lon` = `10.18` |
| 🟢 `GET /api/transfers` | `page` = `0`, `size` = `5` |

Spécialités : `REANIMATION`, `TRAUMATOLOGIE`, `CARDIOLOGIE`, `PEDIATRIE`, `NEUROLOGIE`, `BRULES`, `URGENCES_GENERALES`, `MATERNITE`.
Gravités : `FAIBLE`, `MOYENNE`, `ELEVEE`, `CRITIQUE`.

### ms-training — comptes `apprenant`, `formateur`, `gestionnaire`

| Route | Compte | Ce qu'il faut écrire |
|---|---|---|
| 🟢 `GET /api/trainings/formations` | apprenant | rien |
| 🟢 `GET /api/trainings/me/certifications` | apprenant | rien |
| 🟢 `GET /api/trainings/me/inscriptions` | apprenant | rien |
| 🟢 `GET /api/trainings/formations/{id}/sessions` | formateur | `id` = `f3b3c6a2-cf34-4fc3-b9b6-10f165248317` |
| 🟢 `GET /api/trainings/formations/gestion` | formateur | rien |
| 🟢 `GET /api/trainings/statistiques` | formateur | rien (avec `apprenant` → **403**, c'est normal) |
| 🟢 `GET /api/trainings/certifications/verification` | gestionnaire | `numero` = `CERT-2026-00005` (valide) ou `CERT-2026-00019` (révoqué) |

### ms-notification — compte `operateur`

| Route | Ce qu'il faut écrire |
|---|---|
| 🟢 `GET /api/notifications/ping` | rien (sans jeton → **401** : la Gateway exige un jeton partout) |
| 🟢 `GET /api/notifications` | `limit` = `5` |
| 🟢 `GET /api/notifications/statistiques` | rien |
| 🟢 `GET /api/notifications/incidents/{incidentId}/chronologie` | `incidentId` = `11029972-bd32-489c-8ec1-742c6b0d16e2` |

## 4. Lire la réponse

| Code | Signification | Que faire |
|---|---|---|
| **200 / 201** | OK | — |
| **400** | données invalides | relire le corps JSON (champ obligatoire, valeur hors liste) |
| **401** | pas de jeton ou jeton expiré | refaire `get-token.ps1` puis **Authorize** |
| **403** | le rôle n'a pas le droit | prendre le bon compte (tableau du §1) |
| **404** | identifiant inexistant | vérifier l'`id` |
| **500** | erreur serveur | vérifier `pageable` (§2) ; sinon chercher le `correlationId` dans `docker compose logs <service>` |

Vérifiez aussi la ligne **Request URL** : elle doit commencer par `https://localhost:8443/api/...`.
