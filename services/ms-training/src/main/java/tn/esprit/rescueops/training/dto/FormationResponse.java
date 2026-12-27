package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutFormation;

import java.time.Instant;
import java.util.UUID;

public record FormationResponse(UUID id, String titre, String prerequis, String scenarioSimulation,
                                Integer niveauSimulation, StatutFormation statut, Instant creeLe) {
}
