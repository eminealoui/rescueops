package tn.esprit.rescueops.resource.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import tn.esprit.rescueops.resource.domain.Competence;
import tn.esprit.rescueops.resource.domain.FonctionMembre;

import java.util.List;
import java.util.Set;

public record EquipeRequest(
        @NotBlank @Size(max = 100) String nom,
        @Size(max = 36) String chefUserId,
        Set<@NotNull Competence> competences,
        @Size(max = 10) List<@NotNull @Valid Membre> membres) {

    public record Membre(@NotBlank @Size(max = 100) String nom, @NotNull FonctionMembre fonction) {
    }
}
