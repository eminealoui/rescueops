package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.Reservation;
import tn.esprit.rescueops.resource.domain.StatutReservation;

import java.time.Instant;
import java.util.UUID;

public record ReservationResponse(UUID id, UUID ambulanceId, String ambulanceImmatriculation, UUID missionId,
                                  String incidentId, StatutReservation statut, String reserveePar, Instant reserveeLe,
                                  String libereePar, Instant libereeLe) {

    public static ReservationResponse de(Reservation r) {
        return new ReservationResponse(r.getId(), r.getAmbulance().getId(), r.getAmbulance().getImmatriculation(),
                r.getMissionId(), r.getIncidentId(), r.getStatut(), r.getReserveePar(), r.getReserveeLe(),
                r.getLibereePar(), r.getLibereeLe());
    }
}
