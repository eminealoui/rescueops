package tn.esprit.rescueops.resource.dto;

import java.util.UUID;

/** equipeId absent ou null : retire l'équipe de l'ambulance. */
public record AffecterEquipeRequest(UUID equipeId) {
}
