package tn.esprit.rescueops.training.dto;

import java.util.List;
import java.util.UUID;

/** Corrigé réservé au propriétaire et à l'ADMIN; le contenu n'est modifiable que sans tentative. */
public record EvaluationGestionResponse(UUID id, UUID formationId, Integer scoreMinimal, Integer tentativesMax,
                                        boolean active, long nombreTentatives,
                                        List<EvaluationQuestionRequest> questions) {
}
