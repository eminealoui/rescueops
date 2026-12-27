package tn.esprit.rescueops.resource.dto;

import jakarta.validation.constraints.NotNull;
import tn.esprit.rescueops.resource.domain.StatutEquipe;

public record StatutEquipeRequest(@NotNull StatutEquipe statut) {
}
