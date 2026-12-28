package tn.esprit.rescueops.training.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Tentative d'une évaluation; l'identifiant apprenant ne sort que vers le formateur propriétaire/ADMIN. */
public record EvaluationResultatResponse(UUID id, UUID evaluationId, String apprenantUserId,
                                         BigDecimal scoreSur100, boolean reussie, Instant soumiseLe,
                                         String apprenantDisplayName) {
    public EvaluationResultatResponse(UUID id, UUID evaluationId, String apprenantUserId,
                                      BigDecimal scoreSur100, boolean reussie, Instant soumiseLe) {
        this(id, evaluationId, apprenantUserId, scoreSur100, reussie, soumiseLe, null);
    }
}
