package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutExecutionSimulation;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record SimulationExecutionHistoriqueResponse(UUID id, UUID scenarioRevisionId, UUID scenarioKey,
                                                     int revision, UUID formationId, String scenarioTitre,
                                                     String apprenantUserId,
                                                     StatutExecutionSimulation statut, BigDecimal scoreSur100,
                                                     Instant commenceeLe, Instant termineeLe,
                                                     List<SimulationReponseHistoriqueResponse> reponses) {
}
