package tn.esprit.rescueops.training.event;

import tn.esprit.rescueops.training.domain.ActionCertification;

import java.time.LocalDate;
import java.util.UUID;

public record CertificationMajPayload(UUID certificationId, UUID titulaireUserId, UUID evaluationId,
                                      UUID formationId, LocalDate valideJusquAu,
                                      ActionCertification action) {
}
