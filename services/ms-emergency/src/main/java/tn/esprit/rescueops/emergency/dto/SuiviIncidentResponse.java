package tn.esprit.rescueops.emergency.dto;

import tn.esprit.rescueops.emergency.client.DispatchClient;
import tn.esprit.rescueops.emergency.client.MissionClient;
import tn.esprit.rescueops.emergency.client.ResourceClient;

import java.util.List;

/** Incident complété par les autres services. indisponibles : ce qui n'a pas pu être lu, et pourquoi. */
public record SuiviIncidentResponse(
        IncidentResponse incident,
        List<DispatchClient.Affectation> affectations,
        List<ResourceClient.Ambulance> ambulances,
        List<MissionClient.Mission> missions,
        List<String> indisponibles
) {
}
