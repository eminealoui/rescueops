package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.*;

import java.time.Instant;
import java.util.UUID;

public record MaintenanceResponse(UUID id, UUID ambulanceId, String ambulanceImmatriculation, TypeMaintenance type,
                                  String description, Instant datePrevue, StatutMaintenance statut, Instant demarreeLe,
                                  Instant termineeLe) {

    public static MaintenanceResponse de(Maintenance m) {
        return new MaintenanceResponse(m.getId(), m.getAmbulance().getId(), m.getAmbulance().getImmatriculation(),
                m.getType(), m.getDescription(), m.getDatePrevue(), m.getStatut(), m.getDemarreeLe(), m.getTermineeLe());
    }
}
