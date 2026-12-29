package tn.esprit.rescueops.training.dto;

import java.util.List;
import java.util.UUID;

public record SimulationSituationApprenantResponse(UUID id, int ordre, String titre, String consigne,
                                                    List<SimulationActionApprenantResponse> actions) {
}
