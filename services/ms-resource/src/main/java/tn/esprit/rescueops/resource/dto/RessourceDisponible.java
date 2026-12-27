package tn.esprit.rescueops.resource.dto;

import java.util.List;
import java.util.UUID;

/** Contrat lu par ms-dispatch (ResourceClient.ResourceDto) : ne pas renommer ces champs sans prévenir son équipe. */
public record RessourceDisponible(UUID id, String nom, String type, boolean disponible, Double latitude,
                                  Double longitude, List<String> competences) {
}
