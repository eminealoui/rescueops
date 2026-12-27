package tn.esprit.rescueops.training.dto;

import java.util.UUID;

/** DTO de gestion uniquement : points et feedback ne sont jamais utilisés pour l'apprenant. */
public record SimulationActionGestionResponse(UUID id, int ordre, String libelle, String feedback, int points) {
}
