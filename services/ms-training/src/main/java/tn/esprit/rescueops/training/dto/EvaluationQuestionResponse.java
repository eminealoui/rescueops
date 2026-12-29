package tn.esprit.rescueops.training.dto;

import java.util.List;
import java.util.UUID;

public record EvaluationQuestionResponse(UUID id, String enonce, int ordre,
                                         List<EvaluationOptionResponse> options) {
}
