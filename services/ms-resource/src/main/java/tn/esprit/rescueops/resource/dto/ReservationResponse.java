package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.Reservation;
import tn.esprit.rescueops.resource.domain.StatutReservation;

import java.time.Instant;
import java.util.UUID;

/** ambulancierKeycloakId : chef de l'équipe de l'ambulance, à qui ms-dispatch confie la mission. */
public record ReservationResponse(UUID id, UUID ambulanceId, String ambulanceImmatriculation, UUID missionId,
                                  String incidentId, StatutReservation statut, String reserveePar, Instant reserveeLe,
                                  String libereePar, Instant libereeLe, String ambulancierKeycloakId) {

    public static ReservationResponse de(Reservation r) {
        var equipe = r.getAmbulance().getEquipe();
        return new ReservationResponse(r.getId(), r.getAmbulance().getId(), r.getAmbulance().getImmatriculation(),
                r.getMissionId(), r.getIncidentId(), r.getStatut(), r.getReserveePar(), r.getReserveeLe(),
                r.getLibereePar(), r.getLibereeLe(),
                equipe == null ? null : equipe.getChefUserId());
    }
}
