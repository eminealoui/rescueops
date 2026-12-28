package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public record SessionFormationRequest(
        @NotNull Instant dateDebut,
        @NotNull @Min(1) Integer capacite,
        Instant dateFin,
        @Size(max = 255) String lieu) {

    public SessionFormationRequest(Instant dateDebut, Integer capacite) {
        this(dateDebut, capacite, null, null);
    }
}
