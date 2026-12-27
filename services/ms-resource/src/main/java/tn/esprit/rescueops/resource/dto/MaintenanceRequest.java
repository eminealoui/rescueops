package tn.esprit.rescueops.resource.dto;

import jakarta.validation.constraints.*;
import tn.esprit.rescueops.resource.domain.TypeMaintenance;

import java.time.Instant;
import java.util.UUID;

public record MaintenanceRequest(@NotNull UUID ambulanceId, @NotNull TypeMaintenance type,
                                 @Size(max = 500) String description, @NotNull Instant datePrevue) {
}
