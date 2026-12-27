package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;

public record SessionFormationRequest(
        @NotNull Instant dateDebut,
        @NotNull @Min(1) Integer capacite) {
}
