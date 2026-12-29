package tn.esprit.rescueops.training.dto;

import java.util.List;
import java.util.UUID;

public record SimulationSituationGestionResponse(UUID id, int ordre, String titre, String consigne,
                                                   int pointsMax, List<SimulationActionGestionResponse> actions) {
}
