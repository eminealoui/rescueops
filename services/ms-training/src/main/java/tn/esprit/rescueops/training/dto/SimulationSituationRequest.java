package tn.esprit.rescueops.training.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

public record SimulationSituationRequest(
        @NotBlank @Size(max = 150) String titre,
        @NotBlank @Size(max = 2000) String consigne,
        @NotNull @Min(1) @Max(100) Integer pointsMax,
        List<@Valid SimulationActionRequest> actions) {
}
