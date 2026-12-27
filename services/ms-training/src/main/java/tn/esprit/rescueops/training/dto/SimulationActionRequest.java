package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SimulationActionRequest(
        @NotBlank @Size(max = 500) String libelle,
        @NotBlank @Size(max = 1000) String feedback,
        @NotNull @Min(0) @Max(100) Integer points) {
}
