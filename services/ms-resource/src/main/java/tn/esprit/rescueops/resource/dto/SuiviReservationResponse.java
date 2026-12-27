package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.client.IncidentClient;
import tn.esprit.rescueops.resource.client.MissionClient;

import java.util.List;

/**
 * Réservation complétée par les données des autres services.
 * indisponibles : ce qui n'a pas pu être lu, et pourquoi (les champs correspondants sont null).
 */
public record SuiviReservationResponse(ReservationResponse reservation, IncidentClient.Incident incident,
                                       List<MissionClient.Mission> missions, String reserveeParNom,
                                       String ambulancierNom, List<String> indisponibles) {
}
