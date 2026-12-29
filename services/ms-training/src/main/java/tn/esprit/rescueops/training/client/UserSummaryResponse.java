package tn.esprit.rescueops.training.client;

/** Contrat minimal de GET /api/users/{keycloakId}/summary dans ms-user. */
public record UserSummaryResponse(String keycloakId, String displayName, String organisation) {
}
