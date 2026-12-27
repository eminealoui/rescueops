package tn.esprit.rescueops.resource.dto;

import jakarta.validation.constraints.Size;

import java.util.UUID;

/** Corps facultatif : relie la réservation à une mission et à un incident quand l'appelant les connaît. */
public record ReserverRequest(UUID missionId, @Size(max = 36) String incidentId) {
}
