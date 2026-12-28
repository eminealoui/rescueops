package tn.esprit.rescueops.intervention.dto;

import tn.esprit.rescueops.intervention.client.IncidentClient;
import tn.esprit.rescueops.intervention.client.ResourceClient;

import java.util.List;

/** Mission complétée par les autres services. indisponibles : ce qui n'a pas pu être lu, et pourquoi. */
public record MissionContexteResponse(MissionResponse mission, IncidentClient.Incident incident,
                                      ResourceClient.Ambulance ambulance, String ambulancierNom,
                                      List<String> indisponibles) {
}
