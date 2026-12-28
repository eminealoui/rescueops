package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.UUID;

public record SessionFormationResponse(UUID id, UUID formationId, Instant dateDebut, int capacite,
                                       long inscrits, long placesRestantes, Instant dateFin, String lieu,
                                       Instant annuleeLe) {
}
