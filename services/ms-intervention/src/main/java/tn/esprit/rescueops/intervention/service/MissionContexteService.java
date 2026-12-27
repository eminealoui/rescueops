package tn.esprit.rescueops.intervention.service;

import org.springframework.stereotype.Service;
import tn.esprit.rescueops.intervention.client.IncidentClient;
import tn.esprit.rescueops.intervention.client.ResourceClient;
import tn.esprit.rescueops.intervention.client.UserClient;
import tn.esprit.rescueops.intervention.dto.MissionContexteResponse;
import tn.esprit.rescueops.intervention.dto.MissionResponse;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static tn.esprit.rescueops.intervention.client.LectureDistante.lire;

/** Rassemble par OpenFeign l'incident, l'ambulance et l'ambulancier d'une mission. */
@Service
public class MissionContexteService {

    private final MissionService missions;
    private final IncidentClient incidents;
    private final ResourceClient ressources;
    private final UserClient users;

    public MissionContexteService(MissionService missions, IncidentClient incidents, ResourceClient ressources,
                                  UserClient users) {
        this.missions = missions;
        this.incidents = incidents;
        this.ressources = ressources;
        this.users = users;
    }

    public MissionContexteResponse consulter(UUID missionId) {
        // Vérifie aussi que l'utilisateur a le droit de lire cette mission.
        MissionResponse m = missions.trouver(missionId);
        List<String> indisponibles = new ArrayList<>();
        var incident = m.incidentId() == null ? null
            : lire("ms-emergency", indisponibles, () -> incidents.trouver(m.incidentId().toString()));
        var ambulance = m.ambulanceId() == null ? null
            : lire("ms-resource", indisponibles, () -> ressources.ambulance(m.ambulanceId().toString()));
        var ambulancier = m.ambulancierKeycloakId() == null ? null
            : lire("ms-user", indisponibles, () -> users.resume(m.ambulancierKeycloakId()));
        return new MissionContexteResponse(m, incident, ambulance,
            ambulancier == null ? null : ambulancier.displayName(), indisponibles);
    }
}
