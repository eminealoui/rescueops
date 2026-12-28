package tn.esprit.rescueops.training.service;

import feign.FeignException;
import feign.Request;
import feign.Response;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.training.client.MsUserSummaryClient;
import tn.esprit.rescueops.training.client.UserSummaryResponse;
import tn.esprit.rescueops.training.domain.Certification;
import tn.esprit.rescueops.training.domain.Evaluation;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.dto.CertificationVerificationResponse;
import tn.esprit.rescueops.training.repository.CertificationRepository;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CertificationDocumentServiceTest {

    private static final String HOLDER_ID = "learner-55f15688";
    private static final String VERIFICATION_BASE = "https://rescueops.example/verification/certifications";
    private final CertificationRepository certifications = mock(CertificationRepository.class);
    private final MsUserSummaryClient users = mock(MsUserSummaryClient.class);
    private final CertificationPdfGenerator pdfGenerator = mock(CertificationPdfGenerator.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-25T00:30:00Z"), ZoneOffset.UTC);
    private final CertificationDocumentService service = new CertificationDocumentService(
            certifications, users, pdfGenerator, clock, VERIFICATION_BASE);

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void titulaireApprenantTelechargeAvecSonNomEtUneUrlSansJeton() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation d’urgence", LocalDate.of(2027, 12, 24))));
        when(users.summary(HOLDER_ID)).thenReturn(new UserSummaryResponse(HOLDER_ID, "Élodie Noël", "Non exposée"));
        when(pdfGenerator.generate(any(CertificationPdfData.class))).thenReturn("%PDF-test".getBytes(StandardCharsets.US_ASCII));
        FormationServiceTest.authentifierAvecRoles(HOLDER_ID, "APPRENANT", "FORMATEUR");

        byte[] pdf = service.pdfPourTitulaire(id);

        assertThat(new String(pdf, StandardCharsets.US_ASCII)).isEqualTo("%PDF-test");
        var data = org.mockito.ArgumentCaptor.forClass(CertificationPdfData.class);
        verify(pdfGenerator).generate(data.capture());
        assertThat(data.getValue().titulaire()).isEqualTo("Élodie Noël");
        assertThat(data.getValue().formation()).isEqualTo("Formation d’urgence");
        assertThat(data.getValue().verificationUrl()).isEqualTo(VERIFICATION_BASE + "/" + id);
        assertThat(data.getValue().verificationUrl()).doesNotContain("token", "email", HOLDER_ID);
    }

    @Test
    void compteMultiroleNonTitulaireNeTelechargePasLeCertificatEtranger() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2027, 1, 1))));
        FormationServiceTest.authentifierAvecRoles("autre-apprenant", "FORMATEUR", "APPRENANT");

        assertThatThrownBy(() -> service.pdfPourTitulaire(id)).isInstanceOf(NotFoundException.class);
        verify(users, never()).summary(any());
        verify(pdfGenerator, never()).generate(any());
    }

    @Test
    void verificationEstLimiteeAuTitulaireOuAuxRolesAdminEtRessourcesEtUtiliseUtc() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2026, 12, 24))));
        when(users.summary(HOLDER_ID)).thenReturn(new UserSummaryResponse(HOLDER_ID, "Élodie Noël", null));
        FormationServiceTest.authentifierAvecRoles("verificateur", "GESTIONNAIRE_RESSOURCES");

        CertificationVerificationResponse response = service.verifier(id);

        assertThat(response.certificationId()).isEqualTo(id);
        assertThat(response.titulaire()).isEqualTo("Élodie Noël");
        assertThat(response.formation()).isEqualTo("Formation");
        assertThat(response.valideJusquAu()).isEqualTo(LocalDate.of(2026, 12, 24));
        assertThat(response.valide()).isFalse();
        assertThat(response.toString()).doesNotContain(HOLDER_ID, "Non exposée");
    }

    @Test
    void validiteSuitLeJourUtcMemeSiLeFuseauLocalEstDejaAuLendemain() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2026, 12, 24))));
        when(users.summary(HOLDER_ID)).thenReturn(new UserSummaryResponse(HOLDER_ID, "Élodie Noël", null));
        CertificationDocumentService utcService = new CertificationDocumentService(certifications, users,
                pdfGenerator, Clock.fixed(Instant.parse("2026-12-24T23:30:00Z"),
                java.time.ZoneId.of("Pacific/Kiritimati")), VERIFICATION_BASE);
        FormationServiceTest.authentifierAvecRoles(HOLDER_ID, "APPRENANT");

        assertThat(utcService.verifier(id).valide()).isTrue();
    }

    @Test
    void apprenantNeVerifiePasLeCertificatDUnAutreTitulaire() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2027, 1, 1))));
        FormationServiceTest.authentifierAvecRoles("autre-apprenant", "APPRENANT");

        assertThatThrownBy(() -> service.verifier(id)).isInstanceOf(NotFoundException.class);
        verify(users, never()).summary(any());
    }

    @Test
    void indisponibiliteDeMsUserConserveLeCertificatAvecUnNomDeSecours() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2027, 1, 1))));
        when(users.summary(HOLDER_ID)).thenThrow(msUserFailure(503));
        FormationServiceTest.authentifierAvecRoles(HOLDER_ID, "APPRENANT");

        service.pdfPourTitulaire(id);
        var data = org.mockito.ArgumentCaptor.forClass(CertificationPdfData.class);
        verify(pdfGenerator).generate(data.capture());
        assertThat(data.getValue().titulaire()).isEqualTo("Titulaire non identifié");
    }

    @Test
    void nomOuTitreAbsentEstRefuseAuLieuDeFabriquerUneValeur() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2027, 1, 1))));
        when(users.summary(HOLDER_ID)).thenReturn(new UserSummaryResponse(HOLDER_ID, "Utilisateur", null));
        FormationServiceTest.authentifierAvecRoles(HOLDER_ID, "APPRENANT");
        service.pdfPourTitulaire(id);
        var fallback = org.mockito.ArgumentCaptor.forClass(CertificationPdfData.class);
        verify(pdfGenerator).generate(fallback.capture());
        assertThat(fallback.getValue().titulaire()).isEqualTo("Titulaire non identifié");

        SecurityContextHolder.clearContext();
        Certification withoutTitle = certification(id, HOLDER_ID, " ", LocalDate.of(2027, 1, 1));
        when(certifications.findById(id)).thenReturn(Optional.of(withoutTitle));
        when(users.summary(HOLDER_ID)).thenReturn(new UserSummaryResponse(HOLDER_ID, "Élodie Noël", null));
        FormationServiceTest.authentifierAvecRoles(HOLDER_ID, "APPRENANT");
        assertThatThrownBy(() -> service.pdfPourTitulaire(id)).isInstanceOf(ResponseStatusException.class);
        verify(pdfGenerator).generate(any());
    }

    @Test
    void refuseUnResumeMsUserAssocieAuMauvaisCompteEtAfficheLeNomDeSecours() {
        UUID id = UUID.randomUUID();
        when(certifications.findById(id)).thenReturn(Optional.of(certification(id, HOLDER_ID,
                "Formation", LocalDate.of(2027, 1, 1))));
        when(users.summary(HOLDER_ID)).thenReturn(new UserSummaryResponse("autre-utilisateur", "Nom inattendu", null));
        FormationServiceTest.authentifierAvecRoles(HOLDER_ID, "APPRENANT");

        service.pdfPourTitulaire(id);
        var data = org.mockito.ArgumentCaptor.forClass(CertificationPdfData.class);
        verify(pdfGenerator).generate(data.capture());
        assertThat(data.getValue().titulaire()).isEqualTo("Titulaire non identifié");
    }

    private static Certification certification(UUID id, String holder, String title, LocalDate expiry) {
        Formation formation = new Formation();
        formation.setTitre(title);
        Evaluation evaluation = new Evaluation();
        evaluation.setFormation(formation);
        Certification certification = new Certification();
        certification.setId(id);
        certification.setEvaluation(evaluation);
        certification.setTitulaireUserId(holder);
        certification.setDateDelivrance(Instant.parse("2026-12-24T23:30:00Z"));
        certification.setValideJusquAu(expiry);
        return certification;
    }

    private static FeignException msUserFailure(int status) {
        Request request = Request.create(Request.HttpMethod.GET, "http://ms-user/api/users/summary",
                Map.of(), Request.Body.empty(), new feign.RequestTemplate());
        Response response = Response.builder().status(status).reason("ms-user unavailable")
                .request(request).headers(Map.of()).build();
        return FeignException.errorStatus("MsUserSummaryClient#summary", response);
    }
}
