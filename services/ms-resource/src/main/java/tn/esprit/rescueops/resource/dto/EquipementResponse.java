package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.*;

import java.util.UUID;

public record EquipementResponse(UUID id, String nom, String numeroSerie, TypeEquipement type, EtatEquipement etat,
                                 UUID ambulanceId, String ambulanceImmatriculation) {

    public static EquipementResponse de(Equipement e) {
        Ambulance a = e.getAmbulance();
        return new EquipementResponse(e.getId(), e.getNom(), e.getNumeroSerie(), e.getType(), e.getEtat(),
                a == null ? null : a.getId(), a == null ? null : a.getImmatriculation());
    }
}
