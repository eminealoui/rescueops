package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record CertificationResponse(UUID id, UUID evaluationId, UUID formationId, UUID titulaireUserId,
                                    Instant dateDelivrance, LocalDate valideJusquAu, boolean valide,
                                    String titulaireDisplayName) {
    public CertificationResponse(UUID id, UUID evaluationId, UUID formationId, UUID titulaireUserId,
                                 Instant dateDelivrance, LocalDate valideJusquAu, boolean valide) {
        this(id, evaluationId, formationId, titulaireUserId, dateDelivrance, valideJusquAu, valide, null);
    }
}
