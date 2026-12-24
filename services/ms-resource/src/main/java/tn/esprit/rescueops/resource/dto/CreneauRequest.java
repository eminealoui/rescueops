package tn.esprit.rescueops.resource.dto;

import jakarta.validation.constraints.NotNull;

import java.time.Instant;

public record CreneauRequest(@NotNull Instant debut, @NotNull Instant fin) {
}
