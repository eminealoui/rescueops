package tn.esprit.rescueops.emergency.service;

import feign.FeignException;
import feign.Request;
import feign.Response;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import tn.esprit.rescueops.emergency.client.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SuiviIncidentServiceTest {

    private final DispatchClient dispatch = mock(DispatchClient.class);
    private final ResourceClient ressources = mock(ResourceClient.class);
    private final MissionClient missions = mock(MissionClient.class);

    @Test
    void neLitQueLesAmbulancesConfirmeesEtSignaleLesServicesArretes() {
        UUID id = UUID.randomUUID();
        when(dispatch.parIncident(id.toString())).thenReturn(List.of(
                new DispatchClient.Affectation(1L, "a-1", "AMBULANCE", "ANNULEE", 0.5, Instant.now(), Instant.now()),
                new DispatchClient.Affectation(2L, "a-2", "AMBULANCE", "CONFIRMEE", 0.8, Instant.now(), Instant.now())));
        when(ressources.ambulance("a-2")).thenReturn(new ResourceClient.Ambulance(UUID.randomUUID(), "198 TU 7421",
                "SECOURS", "RESERVEE", null, null, null, "Bravo"));
        when(missions.parIncident(id.toString())).thenThrow(erreur(503));

        var suivi = new SuiviIncidentService(mock(IncidentService.class), dispatch, ressources, missions).suivre(id);

        assertEquals(2, suivi.affectations().size());
        assertEquals(1, suivi.ambulances().size());
        assertEquals("198 TU 7421", suivi.ambulances().getFirst().immatriculation());
        assertEquals(List.of("ms-intervention : service injoignable"), suivi.indisponibles());
        verify(ressources, never()).ambulance("a-1");
    }

    private static FeignException erreur(int statut) {
        Request requete = Request.create(Request.HttpMethod.GET, "/", Map.of(), null, StandardCharsets.UTF_8, null);
        return FeignException.errorStatus("appel", Response.builder().status(statut).request(requete).headers(Map.of()).build());
    }
}
