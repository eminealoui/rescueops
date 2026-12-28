package tn.esprit.rescueops.training.dto;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

public record ProgressionFormationResponse(UUID formationId, String formationTitre, String prerequis,
                                           List<InscriptionProgressionResponse> inscriptions,
                                           int etapesAccomplies, int etapesApplicables,
                                           BigDecimal progressionPourcent,
                                           List<EtapeProgressionResponse> etapes,
                                           List<ConditionCertificationProgressionResponse> certifications) {
}
