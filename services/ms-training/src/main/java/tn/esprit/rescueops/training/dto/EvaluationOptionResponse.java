package tn.esprit.rescueops.training.dto;

import java.util.UUID;

/** Le DTO apprenant ne contient jamais l'indicateur de bonne réponse. */
public record EvaluationOptionResponse(UUID id, String texte, int ordre) {
}
