package tn.esprit.rescueops.resource.dto;

import jakarta.validation.constraints.*;
import tn.esprit.rescueops.resource.domain.TypeAmbulance;

/** Création ou modification d'une ambulance. Sans type, l'ambulance est de type SECOURS. */
public record AmbulanceRequest(
        @NotBlank @Size(max = 50) String immatriculation,
        TypeAmbulance type,
        @Size(max = 100) String modele,
        @Size(max = 150) String position,
        @DecimalMin("-90.0") @DecimalMax("90.0") Double latitude,
        @DecimalMin("-180.0") @DecimalMax("180.0") Double longitude) {
}
