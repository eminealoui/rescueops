package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record EvaluationResponse(UUID id, UUID formationId, Integer scoreMinimal, Instant creeLe,
                                 List<EvaluationQuestionResponse> questions) {
}
