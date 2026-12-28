package tn.esprit.rescueops.dispatch.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Correction d'une affectation PROPOSEE par un administrateur.
 * L'incident et le statut ne sont pas modifiables : le cycle de vie passe par confirmer / annuler.
 */
public record AffectationModification(
        @NotBlank(message = "L'identifiant de la ressource est obligatoire")
        @Size(max = 100)
        String ressourceId,

        @Size(max = 50)
        String typeRessource,

        @Size(max = 1000, message = "La justification est limitée à 1000 caractères")
        String justification
) {}
