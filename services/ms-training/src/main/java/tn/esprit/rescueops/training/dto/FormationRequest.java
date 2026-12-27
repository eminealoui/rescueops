package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Les champs ajoutés restent facultatifs pour accepter les requêtes Formation déjà utilisées. */
public record FormationRequest(
        @Size(max = 255) String titre,
        @NotBlank @Size(max = 500) String prerequis,
        String scenarioSimulation,
        Integer niveauSimulation) {
}
