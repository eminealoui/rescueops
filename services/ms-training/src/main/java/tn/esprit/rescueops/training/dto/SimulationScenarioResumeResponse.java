package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;

import java.time.Instant;
import java.util.UUID;

public record SimulationScenarioResumeResponse(UUID id, UUID scenarioKey, UUID formationId, int revision,
                                                String titre, String description, Integer niveau,
                                                StatutScenarioSimulation statut, Instant publieLe) {
}
