package tn.esprit.rescueops.resource.service;

import org.springframework.stereotype.Service;
import tn.esprit.rescueops.resource.client.IncidentClient;
import tn.esprit.rescueops.resource.client.MissionClient;
import tn.esprit.rescueops.resource.client.UserClient;
import tn.esprit.rescueops.resource.dto.ReservationResponse;
import tn.esprit.rescueops.resource.dto.SuiviReservationResponse;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static tn.esprit.rescueops.resource.client.LectureDistante.lire;

/** Rassemble par OpenFeign l'incident, la mission et les noms liés à une réservation. Aucune transaction ouverte ici. */
@Service
public class SuiviReservationService {

    private final ReservationService reservations;
    private final IncidentClient incidents;
    private final MissionClient missions;
    private final UserClient users;

    public SuiviReservationService(ReservationService reservations, IncidentClient incidents, MissionClient missions,
                                   UserClient users) {
        this.reservations = reservations;
        this.incidents = incidents;
        this.missions = missions;
        this.users = users;
    }

    public SuiviReservationResponse suivre(UUID reservationId) {
        ReservationResponse r = reservations.trouver(reservationId);
        List<String> indisponibles = new ArrayList<>();
        IncidentClient.Incident incident = null;
        List<MissionClient.Mission> liees = null;
        if (r.incidentId() != null) {
            incident = lire("ms-emergency", indisponibles, () -> incidents.trouver(r.incidentId()));
            liees = lire("ms-intervention", indisponibles, () -> missions.parIncident(r.incidentId()));
        }
        return new SuiviReservationResponse(r, incident,
                liees == null ? List.of() : liees.stream().filter(m -> r.ambulanceId().equals(m.ambulanceId())).toList(),
                nom(r.reserveePar(), indisponibles), nom(r.ambulancierKeycloakId(), indisponibles), indisponibles);
    }

    private String nom(String keycloakId, List<String> indisponibles) {
        if (keycloakId == null) {
            return null;
        }
        UserClient.Utilisateur u = lire("ms-user", indisponibles, () -> users.resume(keycloakId));
        return u == null ? null : u.displayName();
    }
}
