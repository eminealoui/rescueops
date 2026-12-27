package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.Ambulance;
import tn.esprit.rescueops.resource.domain.Disponibilite;
import tn.esprit.rescueops.resource.domain.TypeAmbulance;

import java.time.Instant;
import java.util.UUID;

public record AmbulanceResponse(UUID id, String immatriculation, TypeAmbulance type, String modele, Disponibilite statut,
                                String position, Double latitude, Double longitude, UUID equipeId, String equipeNom,
                                Instant creeLe) {

    public static AmbulanceResponse de(Ambulance a) {
        var e = a.getEquipe();
        return new AmbulanceResponse(a.getId(), a.getImmatriculation(), a.getType(), a.getModele(), a.getStatut(),
                a.getPosition(), a.getLatitude(), a.getLongitude(), e == null ? null : e.getId(),
                e == null ? null : e.getNom(), a.getCreeLe());
    }
}
