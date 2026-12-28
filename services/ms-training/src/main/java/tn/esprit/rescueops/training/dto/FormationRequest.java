package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;

/**
 * Les champs ajoutés restent facultatifs pour accepter les requêtes Formation déjà utilisées.
 * {@code prerequisFormationId} désigne une formation dont une certification valide est exigée à l'inscription.
 */
public record FormationRequest(
        @Size(max = 255) String titre,
        @NotBlank @Size(max = 500) String prerequis,
        String scenarioSimulation,
        Integer niveauSimulation,
        UUID prerequisFormationId) {

    public FormationRequest(String titre, String prerequis, String scenarioSimulation, Integer niveauSimulation) {
        this(titre, prerequis, scenarioSimulation, niveauSimulation, null);
    }
}
