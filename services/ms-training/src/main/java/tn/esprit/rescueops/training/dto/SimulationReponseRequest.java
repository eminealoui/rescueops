package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/** Aucun userId, point ou score client n'est accepté. */
public record SimulationReponseRequest(@NotNull UUID situationId, @NotNull UUID actionId) {
}
