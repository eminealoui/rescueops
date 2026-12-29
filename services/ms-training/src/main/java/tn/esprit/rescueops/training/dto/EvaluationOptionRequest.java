package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record EvaluationOptionRequest(
        @NotBlank @Size(max = 500) String texte,
        @NotNull Boolean correcte) {
}
