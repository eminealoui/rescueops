package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SimulationScenarioGestionResponse(UUID id, UUID scenarioKey, UUID formationId, int revision,
                                                 String titre, String description, Integer niveau,
                                                 StatutScenarioSimulation statut, String creePar, Instant creeLe,
                                                 Instant publieLe,
                                                 List<SimulationSituationGestionResponse> situations,
                                                 String creeParDisplayName) {
    public SimulationScenarioGestionResponse(UUID id, UUID scenarioKey, UUID formationId, int revision,
                                              String titre, String description, Integer niveau,
                                              StatutScenarioSimulation statut, String creePar, Instant creeLe,
                                              Instant publieLe, List<SimulationSituationGestionResponse> situations) {
        this(id, scenarioKey, formationId, revision, titre, description, niveau, statut, creePar, creeLe,
                publieLe, situations, null);
    }
}
