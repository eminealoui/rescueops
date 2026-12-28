package tn.esprit.rescueops.emergency.service;

import org.springframework.stereotype.Service;
import tn.esprit.rescueops.emergency.client.DispatchClient;
import tn.esprit.rescueops.emergency.client.MissionClient;
import tn.esprit.rescueops.emergency.client.ResourceClient;
import tn.esprit.rescueops.emergency.dto.IncidentResponse;
import tn.esprit.rescueops.emergency.dto.SuiviIncidentResponse;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import static tn.esprit.rescueops.emergency.client.LectureDistante.lire;

/** Rassemble par OpenFeign les affectations, ambulances et missions d'un incident. */
@Service
public class SuiviIncidentService {

    private final IncidentService incidents;
    private final DispatchClient dispatch;
    private final ResourceClient ressources;
    private final MissionClient missions;

    public SuiviIncidentService(
            IncidentService incidents,
            DispatchClient dispatch,
            ResourceClient ressources,
            MissionClient missions
    ) {
        this.incidents = incidents;
        this.dispatch = dispatch;
        this.ressources = ressources;
        this.missions = missions;
    }

    public SuiviIncidentResponse suivre(UUID incidentId) {
        IncidentResponse incident = incidents.trouver(incidentId);
        String id = incidentId.toString();
        List<String> indisponibles = new ArrayList<>();

        var affectations = ouVide(lire("ms-dispatch", indisponibles, () -> dispatch.parIncident(id)));
        var ambulances = affectations.stream()
                .filter(a -> "CONFIRMEE".equals(a.statut()))
                .map(DispatchClient.Affectation::ressourceId)
                .distinct()
                .map(r -> lire("ms-resource", indisponibles, () -> ressources.ambulance(r)))
                .filter(Objects::nonNull)
                .toList();
        var liees = ouVide(lire("ms-intervention", indisponibles, () -> missions.parIncident(id)));

        return new SuiviIncidentResponse(incident, affectations, ambulances, liees, indisponibles);
    }

    private static <T> List<T> ouVide(List<T> liste) {
        return liste == null ? List.of() : liste;
    }
}
