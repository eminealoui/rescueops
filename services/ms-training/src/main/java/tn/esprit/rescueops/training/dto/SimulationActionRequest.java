package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import tn.esprit.rescueops.training.domain.TypeTransitionSimulation;

/** A missing transitionType is interpreted as SUIVANTE for existing linear clients. */
public record SimulationActionRequest(
        @NotBlank @Size(max = 500) String libelle,
        @NotBlank @Size(max = 1000) String feedback,
        @NotNull @Min(0) @Max(100) Integer points,
        TypeTransitionSimulation transitionType,
        @Min(1) Integer situationCibleOrdre) {

    /** Compatibility constructor for existing linear-scenario callers. */
    public SimulationActionRequest(String libelle, String feedback, Integer points) {
        this(libelle, feedback, points, null, null);
    }

    @AssertTrue(message = "Une destination d'étape est requise uniquement pour une transition SITUATION.")
    public boolean isTransitionCoherente() {
        if (transitionType == TypeTransitionSimulation.SITUATION) {
            return situationCibleOrdre != null && situationCibleOrdre > 0;
        }
        return situationCibleOrdre == null;
    }
}
