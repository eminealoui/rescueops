package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.UUID;

public record CertificationCreateRequest(
        @NotNull UUID evaluationId,
        @NotNull UUID titulaireUserId,
        @NotNull LocalDate valideJusquAu) {
}
