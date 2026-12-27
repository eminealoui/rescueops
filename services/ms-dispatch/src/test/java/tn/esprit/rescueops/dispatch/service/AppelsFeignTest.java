package tn.esprit.rescueops.dispatch.service;

import feign.FeignException;
import feign.Request;
import feign.Response;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.mockito.ArgumentCaptor;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.dispatch.client.IncidentClient;
import tn.esprit.rescueops.dispatch.client.ResourceClient;
import tn.esprit.rescueops.dispatch.domain.Affectation;
import tn.esprit.rescueops.dispatch.domain.StatutAffectation;
import tn.esprit.rescueops.dispatch.repository.AffectationRepository;
import tn.esprit.rescueops.dispatch.repository.RecommandationRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

/** Échanges de ms-dispatch avec ms-emergency, ms-resource et ms-intervention. */
class AppelsFeignTest {

    private final IncidentClient incidents = mock(IncidentClient.class);
    private final ResourceClient ressources = mock(ResourceClient.class);
    private final RecommandationRepository recommandations = mock(RecommandationRepository.class);
    private final AffectationRepository affectations = mock(AffectationRepository.class);
    private final RabbitTemplate rabbit = mock(RabbitTemplate.class);
    private final IncidentService incidentService = new IncidentService(incidents);
    private final ScoringService scoring = new ScoringService(ressources, recommandations, incidentService);
    private final AffectationService service =
            new AffectationService(affectations, scoring, incidentService, ressources, rabbit);

    private static IncidentClient.Incident incident(String statut) {
        return new IncidentClient.Incident(UUID.randomUUID(), "Accident", "ACCIDENT_ROUTIER", "Lac 1", 36.80, 10.20, 1,
                statut, "GRAVE", "HAUTE");
    }

    @Test
    void lesRecommandationsManquantesSontCalculeesAvecLesCoordonneesDeLIncident() {
        given(recommandations.findByIncidentIdOrderByScoreDesc("i-1")).willReturn(List.of());
        given(recommandations.saveAll(any())).willAnswer(i -> i.getArgument(0));
        given(incidents.trouver("i-1")).willReturn(incident("VALIDE"));
        given(ressources.getAvailableResources(null)).willReturn(List.of(new ResourceClient.ResourceDto("a-1",
                "214 TU 1190", "AMBULANCE", true, 36.85, 10.20, List.of("REANIMATION"))));

        var liste = service.getRecommandations("i-1");

        assertThat(liste).hasSize(1);
        assertThat(liste.getFirst().distanceKm()).isBetween(5.0, 6.0);
    }

    @Test
    void uneAffectationExigeUnIncidentExistantEtValide() {
        given(incidents.trouver("inconnu")).willThrow(erreur(404));
        given(incidents.trouver("signale")).willReturn(incident("SIGNALE"));
        given(incidents.trouver("valide")).willReturn(incident("VALIDE"));
        given(incidents.trouver("panne")).willThrow(erreur(503));

        assertThatThrownBy(() -> incidentService.verifierAffectable("inconnu")).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> incidentService.verifierAffectable("signale")).isInstanceOf(BusinessRuleException.class);
        assertThatCode(() -> incidentService.verifierAffectable("valide")).doesNotThrowAnyException();
        assertThatCode(() -> incidentService.verifierAffectable("panne")).as("panne de ms-emergency").doesNotThrowAnyException();
    }

    @Test
    void laConfirmationTransmetCeQuIlFautPourCreerLaMission() {
        Affectation a = new Affectation();
        a.setId(12L);
        a.setIncidentId("i-1");
        a.setRessourceId("a-1");
        given(affectations.findById(12L)).willReturn(Optional.of(a));
        given(affectations.save(a)).willReturn(a);
        given(ressources.reserverRessource("a-1", new ResourceClient.ReservationRequete("i-1")))
                .willReturn(new ResourceClient.ReservationDto("a-1", "amb-1"));

        service.confirmerAffectation(12L, "op-1");

        ArgumentCaptor<Object> envoi = ArgumentCaptor.forClass(Object.class);
        verify(rabbit).convertAndSend(eq("rescueops.events"), eq("affectation.confirmee"), envoi.capture());
        var payload = (AffectationService.AffectationConfirmeePayload) ((RescueOpsEvent<?>) envoi.getValue()).payload();
        assertThat(UUID.fromString(payload.affectationId()).getLeastSignificantBits()).isEqualTo(12L);
        assertThat(payload.ambulanceId()).isEqualTo("a-1");
        assertThat(payload.ambulancierKeycloakId()).isEqualTo("amb-1");
    }

    @Test
    void unRefusDeReservationEstExpliqueSansDetailTechnique() {
        Affectation a = new Affectation();
        a.setId(13L);
        a.setIncidentId("i-1");
        a.setRessourceId("a-1");
        given(affectations.findById(13L)).willReturn(Optional.of(a));
        given(ressources.reserverRessource(eq("a-1"), any()))
                .willThrow(erreur(404)).willThrow(erreur(409)).willThrow(erreur(422)).willThrow(new IllegalStateException("panne"));

        for (String attendu : List.of("n'existe pas", "n'est plus disponible", "ne peut pas partir", "n'a pas répondu")) {
            assertThatThrownBy(() -> service.confirmerAffectation(13L, "op-1"))
                    .isInstanceOf(ConflictException.class)
                    .hasMessageContaining(attendu)
                    .hasMessageNotContainingAny("during", "panne", "a-1");
        }
        assertThat(a.getStatut()).isEqualTo(StatutAffectation.PROPOSEE);
    }

    private static FeignException erreur(int statut) {
        Request requete = Request.create(Request.HttpMethod.GET, "/", Map.of(), null, StandardCharsets.UTF_8, null);
        return FeignException.errorStatus("appel", Response.builder().status(statut).request(requete).headers(Map.of()).build());
    }
}
