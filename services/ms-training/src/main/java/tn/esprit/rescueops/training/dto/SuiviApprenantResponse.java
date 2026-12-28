package tn.esprit.rescueops.training.dto;

public record SuiviApprenantResponse(String apprenantUserId, String apprenantDisplayName,
                                     ProgressionFormationResponse progression) {
}
