package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.AfterEach;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.domain.ActionCertification;
import tn.esprit.rescueops.training.domain.Certification;
import tn.esprit.rescueops.training.domain.CertificationEventOutbox;
import tn.esprit.rescueops.training.domain.Evaluation;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.dto.CertificationCreateRequest;
import tn.esprit.rescueops.training.repository.CertificationEventOutboxRepository;
import tn.esprit.rescueops.training.repository.CertificationRepository;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CertificationServiceTest {

    private final EvaluationRepository evaluations = mock(EvaluationRepository.class);
    private final TentativeEvaluationRepository tentatives = mock(TentativeEvaluationRepository.class);
    private final CertificationRepository certifications = mock(CertificationRepository.class);
    private final CertificationEventOutboxRepository outbox = mock(CertificationEventOutboxRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);
    private final UserDisplayNameResolver displayNames = mock(UserDisplayNameResolver.class);
    private final CertificationService service = new CertificationService(evaluations, tentatives,
            certifications, outbox, clock, displayNames);

    @AfterEach
    void nettoyerSecurite() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void delivreSeulementApresReussiteEtAjouteUnEvenementDurable() {
        FormationServiceTest.authentifierAvecRoles("formateur-owner", "FORMATEUR");
        UUID learnerId = UUID.randomUUID();
        Evaluation evaluation = evaluation();
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(tentatives.existsByEvaluation_IdAndApprenantUserIdAndReussieTrue(
                evaluation.getId(), learnerId.toString())).thenReturn(true);
        when(certifications.existsByEvaluation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
                evaluation.getId(), learnerId.toString(), LocalDate.of(2026, 12, 1))).thenReturn(false);
        when(certifications.saveAndFlush(any(Certification.class))).thenAnswer(invocation -> {
            Certification saved = invocation.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        var result = service.delivrer(new CertificationCreateRequest(evaluation.getId(), learnerId,
                LocalDate.of(2026, 12, 1)));

        assertThat(result.dateDelivrance()).isEqualTo(Instant.parse("2026-12-01T10:00:00Z"));
        assertThat(result.valide()).isTrue();
        verify(outbox).save(any(CertificationEventOutbox.class));
        var event = org.mockito.ArgumentCaptor.forClass(CertificationEventOutbox.class);
        verify(outbox).save(event.capture());
        assertThat(event.getValue().getAction()).isEqualTo(ActionCertification.DELIVREE);
    }

    @Test
    void refuseLaCertificationSansTentativeReussie() {
        FormationServiceTest.authentifierAvecRoles("formateur-owner", "FORMATEUR");
        UUID learnerId = UUID.randomUUID();
        Evaluation evaluation = evaluation();
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(tentatives.existsByEvaluation_IdAndApprenantUserIdAndReussieTrue(
                evaluation.getId(), learnerId.toString())).thenReturn(false);

        assertThatThrownBy(() -> service.delivrer(new CertificationCreateRequest(evaluation.getId(), learnerId,
                LocalDate.of(2027, 1, 1))))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("EVALUATION_NON_REUSSIE");
        verify(certifications, never()).save(any());
    }

    @Test
    void empecheDeuxCertificationsValidesPourLeMemeTitulaireEtEvaluation() {
        FormationServiceTest.authentifierAvecRoles("formateur-owner", "FORMATEUR");
        UUID learnerId = UUID.randomUUID();
        Evaluation evaluation = evaluation();
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(tentatives.existsByEvaluation_IdAndApprenantUserIdAndReussieTrue(
                evaluation.getId(), learnerId.toString())).thenReturn(true);
        when(certifications.existsByEvaluation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
                evaluation.getId(), learnerId.toString(), LocalDate.of(2026, 12, 1))).thenReturn(true);

        assertThatThrownBy(() -> service.delivrer(new CertificationCreateRequest(evaluation.getId(), learnerId,
                LocalDate.of(2027, 1, 1))))
                .isInstanceOf(ConflictException.class)
                .extracting("code").isEqualTo("CERTIFICATION_VALIDE_EXISTANTE");
    }

    @Test
    void refuseUneDateDeFinDejaExpiree() {
        FormationServiceTest.authentifierAvecRoles("formateur-owner", "FORMATEUR");
        UUID learnerId = UUID.randomUUID();
        Evaluation evaluation = evaluation();
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));

        assertThatThrownBy(() -> service.delivrer(new CertificationCreateRequest(evaluation.getId(), learnerId,
                LocalDate.of(2026, 11, 30))))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("DATE_EXPIRATION_INVALIDE");
        verify(evaluations).findByIdForUpdate(evaluation.getId());
        verify(certifications, never()).save(any());
    }

    @Test
    void refuseLaDelivranceAuFormateurNonProprietaireEtAutoriseAdminMultiRole() {
        UUID learnerId = UUID.randomUUID();
        Evaluation evaluation = evaluation();
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(tentatives.existsByEvaluation_IdAndApprenantUserIdAndReussieTrue(
                evaluation.getId(), learnerId.toString())).thenReturn(true);
        when(certifications.existsByEvaluation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
                evaluation.getId(), learnerId.toString(), LocalDate.of(2026, 12, 1))).thenReturn(false);
        when(certifications.saveAndFlush(any(Certification.class))).thenAnswer(invocation -> {
            Certification saved = invocation.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        FormationServiceTest.authentifierAvecRoles("formateur-outsider", "FORMATEUR");
        assertThatThrownBy(() -> service.delivrer(new CertificationCreateRequest(evaluation.getId(), learnerId,
                LocalDate.of(2027, 1, 1))))
                .isInstanceOf(org.springframework.security.access.AccessDeniedException.class);

        FormationServiceTest.authentifierAvecRoles("admin-1", "ADMIN", "APPRENANT");
        assertThat(service.delivrer(new CertificationCreateRequest(evaluation.getId(), learnerId,
                LocalDate.of(2027, 1, 1))).valide()).isTrue();
    }

    private static Evaluation evaluation() {
        Formation formation = new Formation();
        formation.setId(UUID.randomUUID());
        formation.setCreePar("formateur-owner");
        formation.setStatut(StatutFormation.PUBLIEE);
        Evaluation evaluation = new Evaluation();
        evaluation.setId(UUID.randomUUID());
        evaluation.setFormation(formation);
        return evaluation;
    }
}
