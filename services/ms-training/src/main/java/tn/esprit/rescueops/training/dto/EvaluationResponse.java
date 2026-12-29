package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** {@code tentativesRestantes} n'est renseigné que pour l'apprenant inscrit à une évaluation limitée. */
public record EvaluationResponse(UUID id, UUID formationId, Integer scoreMinimal, Instant creeLe,
                                 List<EvaluationQuestionResponse> questions, Integer tentativesMax,
                                 Integer tentativesRestantes, boolean active) {
    public EvaluationResponse(UUID id, UUID formationId, Integer scoreMinimal, Instant creeLe,
                              List<EvaluationQuestionResponse> questions) {
        this(id, formationId, scoreMinimal, creeLe, questions, null, null, true);
    }
}
