package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.UUID;

public record InscriptionSessionResponse(UUID id, UUID sessionId, String apprenantUserId, Instant inscritLe,
                                         String apprenantDisplayName) {
    public InscriptionSessionResponse(UUID id, UUID sessionId, String apprenantUserId, Instant inscritLe) {
        this(id, sessionId, apprenantUserId, inscritLe, null);
    }
}
