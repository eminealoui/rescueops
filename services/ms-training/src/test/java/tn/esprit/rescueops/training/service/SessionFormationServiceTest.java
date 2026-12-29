package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.SessionFormation;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.SessionFormationRepository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class SessionFormationServiceTest {

    private final FormationRepository formations = mock(FormationRepository.class);
    private final SessionFormationRepository sessions = mock(SessionFormationRepository.class);
    private final InscriptionSessionRepository inscriptions = mock(InscriptionSessionRepository.class);
    private final UserDisplayNameResolver displayNames = mock(UserDisplayNameResolver.class);
    private final SessionFormationService service = new SessionFormationService(formations, sessions, inscriptions,
            mock(tn.esprit.rescueops.training.repository.CertificationRepository.class), displayNames,
            java.time.Clock.systemUTC());

    @AfterEach
    void nettoyerSecurite() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void creerSessionAssocieLaFormation() {
        FormationServiceTest.authentifierAvecRoles("formateur-1", "FORMATEUR");
        UUID formationId = UUID.randomUUID();
        Formation formation = new Formation();
        formation.setId(formationId);
        formation.setCreePar("formateur-1");
        formation.setStatut(StatutFormation.BROUILLON);
        when(formations.findById(formationId)).thenReturn(Optional.of(formation));
        when(sessions.save(any(SessionFormation.class))).thenAnswer(invocation -> {
            SessionFormation session = invocation.getArgument(0);
            session.setId(UUID.randomUUID());
            return session;
        });
        when(inscriptions.countBySession_Id(any())).thenReturn(0L);

        var result = service.creer(formationId, new tn.esprit.rescueops.training.dto.SessionFormationRequest(
                Instant.parse("2099-01-01T10:00:00Z"), 12));

        assertThat(result.formationId()).isEqualTo(formationId);
        assertThat(result.capacite()).isEqualTo(12);
        assertThat(result.placesRestantes()).isEqualTo(12);
    }

    @Test
    void inscriptionUtiliseLaSessionVerrouilleeEtRefuseUneSessionPleine() {
        FormationServiceTest.authentifierAvecRoles("apprenant-1", "APPRENANT");
        UUID sessionId = UUID.randomUUID();
        SessionFormation session = session(sessionId, 1);
        when(sessions.findByIdForUpdate(sessionId)).thenReturn(Optional.of(session));
        when(inscriptions.existsBySession_IdAndApprenantUserId(sessionId, "apprenant-1")).thenReturn(false);
        when(inscriptions.countBySession_Id(sessionId)).thenReturn(1L);

        assertThatThrownBy(() -> service.inscrire(sessionId))
                .isInstanceOf(ConflictException.class)
                .extracting("code").isEqualTo("SESSION_COMPLETE");
    }

    @Test
    void inscriptionEnDoubleEstUnConflit() {
        FormationServiceTest.authentifierAvecRoles("apprenant-1", "APPRENANT");
        UUID sessionId = UUID.randomUUID();
        when(sessions.findByIdForUpdate(sessionId)).thenReturn(Optional.of(session(sessionId, 5)));
        when(inscriptions.existsBySession_IdAndApprenantUserId(sessionId, "apprenant-1")).thenReturn(true);

        assertThatThrownBy(() -> service.inscrire(sessionId))
                .isInstanceOf(ConflictException.class)
                .extracting("code").isEqualTo("INSCRIPTION_EXISTANTE");
    }

    @Test
    void inscriptionAbsenteRenvoieNotFound() {
        FormationServiceTest.authentifierAvecRoles("apprenant-1", "APPRENANT");
        UUID sessionId = UUID.randomUUID();
        when(sessions.findByIdForUpdate(sessionId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.inscrire(sessionId)).isInstanceOf(NotFoundException.class);
    }

    @Test
    void inscriptionAuBrouillonRenvoieFormationNonPubliee() {
        FormationServiceTest.authentifierAvecRoles("apprenant-1", "APPRENANT");
        UUID sessionId = UUID.randomUUID();
        SessionFormation session = session(sessionId, 5);
        session.getFormation().setStatut(StatutFormation.BROUILLON);
        when(sessions.findByIdForUpdate(sessionId)).thenReturn(Optional.of(session));

        assertThatThrownBy(() -> service.inscrire(sessionId))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("FORMATION_NON_PUBLIEE");
    }

    @Test
    void adminPossedantAussiLeRoleApprenantConserveLaPrioriteAdmin() {
        FormationServiceTest.authentifierAvecRoles("admin-1", "ADMIN", "APPRENANT");
        UUID sessionId = UUID.randomUUID();
        when(sessions.findByIdForUpdate(sessionId)).thenReturn(Optional.of(session(sessionId, 5)));
        when(inscriptions.existsBySession_IdAndApprenantUserId(sessionId, "admin-1")).thenReturn(false);
        when(inscriptions.countBySession_Id(sessionId)).thenReturn(0L);
        when(inscriptions.saveAndFlush(any())).thenAnswer(invocation -> invocation.getArgument(0));

        assertThat(service.inscrire(sessionId).apprenantUserId()).isEqualTo("admin-1");
    }

    private static SessionFormation session(UUID id, int capacite) {
        Formation formation = new Formation();
        formation.setId(UUID.randomUUID());
        formation.setStatut(StatutFormation.PUBLIEE);
        SessionFormation session = new SessionFormation();
        session.setId(id);
        session.setFormation(formation);
        session.setDateDebut(Instant.now().plusSeconds(86_400));
        session.setCapacite(capacite);
        return session;
    }
}
