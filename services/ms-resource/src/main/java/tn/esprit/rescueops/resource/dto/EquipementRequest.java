package tn.esprit.rescueops.resource.dto;

import jakarta.validation.constraints.*;
import tn.esprit.rescueops.resource.domain.EtatEquipement;
import tn.esprit.rescueops.resource.domain.TypeEquipement;

import java.util.UUID;

/** ambulanceId null : matériel en stock. */
public record EquipementRequest(
        @NotBlank @Size(max = 100) String nom,
        @NotBlank @Size(max = 60) String numeroSerie,
        @NotNull TypeEquipement type,
        @NotNull EtatEquipement etat,
        UUID ambulanceId) {
}
