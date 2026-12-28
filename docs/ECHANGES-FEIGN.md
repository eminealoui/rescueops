# Échanges entre microservices (OpenFeign)

Un service ne lit jamais la base d'un autre : il appelle son API avec un `@FeignClient(name = "ms-xxx")`.
L'adresse vient d'Eureka, et `rescueops-common` transmet le jeton de l'utilisateur : **ses rôles s'appliquent aussi chez l'autre service**.

| Appelant | Appelé | Pour quoi | Où |
|---|---|---|---|
| ms-dispatch | ms-emergency | coordonnées de l'incident, refus s'il n'existe pas ou n'est pas validé | `IncidentClient` |
| ms-dispatch | ms-resource | ambulances disponibles, réserver, libérer | `ResourceClient` |
| ms-emergency | ms-dispatch, ms-resource, ms-intervention | `GET /api/emergencies/{id}/suivi` | `SuiviIncidentService` |
| ms-intervention | ms-emergency, ms-resource, ms-user | `GET /api/interventions/missions/{id}/contexte` | `MissionContexteService` |
| ms-resource | ms-emergency, ms-intervention, ms-user | `GET /api/resources/reservations/{id}/suivi` | `SuiviReservationService` |
| ms-hospital | ms-user | nom du demandeur d'un transfert | `AnnuaireUtilisateurs` |

Nouveau aussi : `GET /api/interventions/missions/incident/{incidentId}` (OPERATEUR, ADMIN).

**Service arrêté ou accès refusé :** la réponse arrive quand même, et `indisponibles` dit ce qui manque.

**Événements RabbitMQ complétés** (un message n'a pas de jeton utilisateur, il doit donc tout contenir) :
- `affectation.confirmee` : `ambulanceId`, `ambulancierKeycloakId` (chef de l'équipe) et `affectationId` au format UUID ;
- `mission.terminee` : `ambulanceId`, pour que ms-resource libère l'ambulance.

L'équipe d'une ambulance doit avoir un **chef** (`chefUserId`, identifiant Keycloak). Sinon la mission n'est pas créée.
