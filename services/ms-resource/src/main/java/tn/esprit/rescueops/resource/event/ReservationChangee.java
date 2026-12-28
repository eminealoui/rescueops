package tn.esprit.rescueops.resource.event;

import tn.esprit.rescueops.resource.domain.Reservation;
import tn.esprit.rescueops.resource.domain.StatutReservation;

import java.util.UUID;

/** Événement interne : réservation créée ou libérée. Publié sur RabbitMQ après commit. */
public record ReservationChangee(UUID reservationId, UUID ambulanceId, UUID missionId, String incidentId,
                                 StatutReservation statut) {

    public static ReservationChangee de(Reservation r) {
        return new ReservationChangee(r.getId(), r.getAmbulance().getId(), r.getMissionId(), r.getIncidentId(), r.getStatut());
    }
}
