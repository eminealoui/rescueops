package tn.esprit.rescueops.intervention.service;

import feign.FeignException;
import feign.Request;
import feign.Response;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import tn.esprit.rescueops.intervention.client.*;
import tn.esprit.rescueops.intervention.domain.StatutMission;
import tn.esprit.rescueops.intervention.dto.MissionResponse;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MissionContexteServiceTest {

    private final MissionService missions = mock(MissionService.class);
    private final IncidentClient incidents = mock(IncidentClient.class);
    private final ResourceClient ressources = mock(ResourceClient.class);
    private final UserClient users = mock(UserClient.class);

    @Test
    void contexteCompletMemeSiUnServiceRefuse() {
        UUID id = UUID.randomUUID(), incident = UUID.randomUUID(), ambulance = UUID.randomUUID();
        when(missions.trouver(id)).thenReturn(
            new MissionResponse(
                id, "Test", StatutMission.ACCEPTEE, Instant.now(),
                "SYSTEM_DISPATCH",
                UUID.randomUUID(), incident, ambulance,
                "amb-1", null, null, null
            )
        );
        when(incidents.trouver(incident.toString())).thenThrow(erreur(403));
        when(ressources.ambulance(ambulance.toString())).thenReturn(new ResourceClient.Ambulance(ambulance,
            "214 TU 1190", "REANIMATION", "RESERVEE", "Lac 1", 36.8, 10.2, "Alpha"));
        when(users.resume("amb-1")).thenReturn(new UserClient.Utilisateur("amb-1", "Ambulancier", null));

        var contexte = new MissionContexteService(missions, incidents, ressources, users).consulter(id);

        assertNull(contexte.incident());
        assertEquals("214 TU 1190", contexte.ambulance().immatriculation());
        assertEquals("Ambulancier", contexte.ambulancierNom());
        assertEquals(List.of("ms-emergency : accès refusé pour votre rôle"), contexte.indisponibles());
    }

    private static FeignException erreur(int statut) {
        Request requete = Request.create(Request.HttpMethod.GET, "/", Map.of(), null, StandardCharsets.UTF_8, null);
        return FeignException.errorStatus("appel", Response.builder().status(statut).request(requete).headers(Map.of()).build());
    }
}
