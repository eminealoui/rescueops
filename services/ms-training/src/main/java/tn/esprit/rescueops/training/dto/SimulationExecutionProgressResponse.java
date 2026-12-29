package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutExecutionSimulation;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record SimulationExecutionProgressResponse(UUID executionId, UUID scenarioRevisionId,
                                                   StatutExecutionSimulation statut,
                                                   SimulationSituationApprenantResponse situationCourante,
                                                   Integer pointsObtenusPourEtapePrecedente,
                                                   String feedbackEtapePrecedente,
                                                   BigDecimal scoreSur100, Instant commenceeLe,
                                                   Instant termineeLe) {
}
