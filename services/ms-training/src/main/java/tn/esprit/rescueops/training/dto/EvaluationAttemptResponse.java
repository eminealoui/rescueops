package tn.esprit.rescueops.training.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record EvaluationAttemptResponse(UUID id, UUID evaluationId, BigDecimal scoreSur100,
                                       boolean reussie, Instant soumiseLe) {
}
