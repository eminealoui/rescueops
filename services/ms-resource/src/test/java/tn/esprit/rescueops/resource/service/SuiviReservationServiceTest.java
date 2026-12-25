package tn.esprit.rescueops.resource.service;

import feign.FeignException;
import feign.Request;
import feign.Response;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import tn.esprit.rescueops.resource.client.*;
import tn.esprit.rescueops.resource.domain.StatutReservation;
import tn.esprit.rescueops.resource.dto.ReservationResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

class SuiviReservationServiceTest {

    private final ReservationService reservations = mock(ReservationService.class);
    private final IncidentClient incidents = mock(IncidentClient.class);
    private final MissionClient missions = mock(MissionClient.class);
    private final UserClient users = mock(UserClient.class);
    private final SuiviReservationService service = new SuiviReservationService(reservations, incidents, missions, users);

    private final UUID id = UUID.randomUUID();
    private final UUID ambulance = UUID.randomUUID();
    private final UUID incident = UUID.randomUUID();

    private void reservation() {
        given(reservations.trouver(id)).willReturn(new ReservationResponse(id, ambulance, "214 TU 1190", null,
                incident.toString(), StatutReservation.ACTIVE, "op-1", Instant.now(), null, null, "amb-1"));
    }

    private MissionClient.Mission mission(UUID ambulanceId) {
        return new MissionClient.Mission(UUID.randomUUID(), "EN_ROUTE", Instant.now(), incident, ambulanceId, "amb-1");
    }

    @Test
    void rassembleLesDonneesDesAutresServices() {
        reservation();
        var laSienne = mission(ambulance);
        given(incidents.trouver(incident.toString())).willReturn(new IncidentClient.Incident(incident, "Accident",
                "ACCIDENT_ROUTIER", "Lac 1", 36.8, 10.2, 2, "EN_COURS", "GRAVE", "HAUTE"));
        given(missions.parIncident(incident.toString())).willReturn(List.of(mission(UUID.randomUUID()), laSienne));
        given(users.resume("op-1")).willReturn(new UserClient.Utilisateur("op-1", "Opératrice", null));
        given(users.resume("amb-1")).willReturn(new UserClient.Utilisateur("amb-1", "Ambulancier", null));

        var suivi = service.suivre(id);

        assertThat(suivi.incident().titre()).isEqualTo("Accident");
        assertThat(suivi.missions()).as("missions des autres ambulances écartées").containsExactly(laSienne);
        assertThat(suivi.reserveeParNom()).isEqualTo("Opératrice");
        assertThat(suivi.ambulancierNom()).isEqualTo("Ambulancier");
        assertThat(suivi.indisponibles()).isEmpty();
    }

    @Test
    void resteLisibleQuandLesAutresServicesRefusentOuSontArretes() {
        reservation();
        given(incidents.trouver(incident.toString())).willThrow(erreur(403));
        given(missions.parIncident(incident.toString())).willThrow(erreur(503));
        given(users.resume("op-1")).willThrow(erreur(404));

        var suivi = service.suivre(id);

        assertThat(suivi.reservation().id()).isEqualTo(id);
        assertThat(suivi.incident()).isNull();
        assertThat(suivi.missions()).isEmpty();
        assertThat(suivi.indisponibles()).containsExactly("ms-emergency : accès refusé pour votre rôle",
                "ms-intervention : service injoignable", "ms-user : donnée introuvable");
    }

    private static FeignException erreur(int statut) {
        Request requete = Request.create(Request.HttpMethod.GET, "/", Map.of(), null, StandardCharsets.UTF_8, null);
        return FeignException.errorStatus("appel", Response.builder().status(statut).request(requete).headers(Map.of()).build());
    }
}
