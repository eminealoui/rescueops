package tn.esprit.rescueops.training.dto;

import java.time.LocalDate;
import java.util.UUID;

public record ConditionCertificationProgressionResponse(UUID evaluationId, int numeroEvaluation,
                                                         StatutConditionCertification statut,
                                                         UUID certificationId, LocalDate valideJusquAu) {
}
