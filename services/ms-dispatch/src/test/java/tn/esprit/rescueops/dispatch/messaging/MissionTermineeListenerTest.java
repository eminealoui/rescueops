package tn.esprit.rescueops.dispatch.messaging;

import org.junit.jupiter.api.Test;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.dispatch.client.ResourceClient;
import tn.esprit.rescueops.dispatch.domain.Affectation;
import tn.esprit.rescueops.dispatch.domain.StatutAffectation;
import tn.esprit.rescueops.dispatch.repository.AffectationRepository;
import tn.esprit.rescueops.dispatch.service.AffectationService;
import tn.esprit.rescueops.dispatch.service.IncidentService;
import tn.esprit.rescueops.dispatch.service.ScoringService;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Fin de mission : l'affectation confirmée de l'ambulance passe à TERMINEE, l'ambulance redevient affectable. */
class MissionTermineeListenerTest {

    private static final String AMBULANCE = "17447fdf-ba88-42e3-bd12-cc0f6caa4496";

    private final AffectationRepository repository = mock(AffectationRepository.class);
    private final AffectationService service = new AffectationService(repository, mock(ScoringService.class),
            mock(IncidentService.class), mock(ResourceClient.class), mock(RabbitTemplate.class));
    private final MissionTermineeListener listener = new MissionTermineeListener(service);

    @Test
    void termineLAffectationConfirmeeDeLAmbulance() {
        Affectation confirmee = new Affectation();
        confirmee.setRessourceId(AMBULANCE);
        confirmee.setStatut(StatutAffectation.CONFIRMEE);
        when(repository.findByRessourceIdAndStatut(AMBULANCE, StatutAffectation.CONFIRMEE)).thenReturn(List.of(confirmee));

        listener.onMissionTerminee(RescueOpsEvent.of("mission.terminee",
                Map.<String, Object>of("missionId", "e3a8a8a8-0000-4000-8000-000000000001", "ambulanceId", AMBULANCE)));

        assertThat(confirmee.getStatut()).isEqualTo(StatutAffectation.TERMINEE);
        verify(repository).saveAll(List.of(confirmee));
    }

    @Test
    void ignoreUneMissionSansAmbulance() {
        listener.onMissionTerminee(RescueOpsEvent.of("mission.terminee",
                Map.<String, Object>of("missionId", "e3a8a8a8-0000-4000-8000-000000000002")));

        verify(repository, never()).findByRessourceIdAndStatut(any(), any());
    }
}
