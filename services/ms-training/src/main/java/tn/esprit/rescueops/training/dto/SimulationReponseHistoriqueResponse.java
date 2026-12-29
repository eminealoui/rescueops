package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.UUID;

public record SimulationReponseHistoriqueResponse(UUID situationId, String situationTitre,
                                                   UUID actionId, String actionChoisie,
                                                   int pointsObtenus, String feedback,
                                                   Instant repondueLe) {
}
