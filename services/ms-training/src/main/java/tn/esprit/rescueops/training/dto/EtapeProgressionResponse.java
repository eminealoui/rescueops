package tn.esprit.rescueops.training.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record EtapeProgressionResponse(UUID id, TypeEtapeProgression type, int numero, String titre,
                                       StatutEtapeProgression statut, int tentatives,
                                       BigDecimal meilleurScoreSur100, BigDecimal dernierScoreSur100,
                                       Boolean reussie, Instant derniereActivite,
                                       UUID executionEnCoursId) {
}
