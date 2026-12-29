package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.UUID;

public record InscriptionProgressionResponse(UUID sessionId, Instant dateDebut, Instant inscritLe,
                                             Instant sessionAnnuleeLe) {
}
