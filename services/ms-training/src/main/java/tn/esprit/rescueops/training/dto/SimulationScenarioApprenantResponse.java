package tn.esprit.rescueops.training.dto;

import java.util.List;
import java.util.UUID;

public record SimulationScenarioApprenantResponse(UUID id, UUID scenarioKey, int revision, String titre,
                                                   String description, Integer niveau,
                                                   List<SimulationSituationApprenantResponse> situations) {
}
