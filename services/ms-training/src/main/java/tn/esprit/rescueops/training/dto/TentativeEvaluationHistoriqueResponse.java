package tn.esprit.rescueops.training.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

/** Résultat de QCM personnel, sans réponse ni indicateur de correction. */
public record TentativeEvaluationHistoriqueResponse(UUID id, UUID evaluationId, UUID formationId,
                                                     String formationTitre, int scoreMinimal,
                                                     BigDecimal scoreSur100, boolean reussie,
                                                     Instant soumiseLe) {
}
