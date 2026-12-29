package tn.esprit.rescueops.training.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Corps de gestion FORMATEUR/ADMIN. Les brouillons peuvent rester incomplets jusqu'à publication. */
public record SimulationScenarioRequest(
        @NotBlank @Size(max = 150) String titre,
        @Size(max = 1000) String description,
        Integer niveau,
        List<@Valid SimulationSituationRequest> situations) {
}
