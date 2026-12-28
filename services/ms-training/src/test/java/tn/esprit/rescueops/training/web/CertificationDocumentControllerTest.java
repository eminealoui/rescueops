package tn.esprit.rescueops.training.web;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tn.esprit.rescueops.training.dto.CertificationVerificationResponse;
import tn.esprit.rescueops.training.service.CertificationDocumentService;
import tn.esprit.rescueops.training.service.CertificationEventPublisher;
import tn.esprit.rescueops.training.service.CertificationExpirationOutboxService;
import tn.esprit.rescueops.training.service.CertificationService;
import tn.esprit.rescueops.training.service.ConsultationFormationService;
import tn.esprit.rescueops.training.service.StatistiquesService;
import tn.esprit.rescueops.training.repository.StatistiquesRepository;
import tn.esprit.rescueops.training.service.EvaluationService;
import tn.esprit.rescueops.training.service.FormationService;
import tn.esprit.rescueops.training.service.SessionFormationService;
import tn.esprit.rescueops.training.service.ServiceProfilIndisponibleException;
import tn.esprit.rescueops.training.service.SimulationService;
import tn.esprit.rescueops.training.service.SuiviPedagogiqueService;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.autoconfigure.exclude="
                + "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration,"
                + "org.springframework.boot.hibernate.autoconfigure.HibernateJpaAutoConfiguration,"
                + "org.springframework.boot.flyway.autoconfigure.FlywayAutoConfiguration",
        "eureka.client.enabled=false",
        "spring.cloud.discovery.enabled=false",
        "rescueops.training.events.enabled=false",
        "management.health.rabbit.enabled=false"})
@AutoConfigureMockMvc
class CertificationDocumentControllerTest {

    @Autowired
    MockMvc mvc;

    @MockitoBean
    FormationService formationService;
    @MockitoBean
    SessionFormationService sessionFormationService;
    @MockitoBean
    EvaluationService evaluationService;
    @MockitoBean
    CertificationService certificationService;
    @MockitoBean
    CertificationEventPublisher certificationEventPublisher;
    @MockitoBean
    CertificationExpirationOutboxService certificationExpirationOutboxService;
    @MockitoBean
    SimulationService simulationService;
    @MockitoBean
    ConsultationFormationService consultationFormationService;
    @MockitoBean
    CertificationDocumentService documentService;
    @MockitoBean
    StatistiquesService statistiquesService;
    @MockitoBean
    StatistiquesRepository statistiquesRepository;
    @MockitoBean
    SuiviPedagogiqueService suiviPedagogiqueService;

    @Test
    void pdfEstReserveAuRoleApprenantEtRenvoieUnTelechargementPrive() throws Exception {
        UUID id = UUID.randomUUID();
        byte[] pdf = "%PDF-test".getBytes(java.nio.charset.StandardCharsets.US_ASCII);
        when(documentService.pdfPourTitulaire(id)).thenReturn(pdf);

        mvc.perform(get("/api/trainings/me/certifications/{id}/pdf", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PDF))
                .andExpect(content().bytes(pdf))
                .andExpect(header().string(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"certificat-rescueops-" + id + ".pdf\""))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));

        verify(documentService).pdfPourTitulaire(id);
    }

    @Test
    void aucunAutreRoleNePeutTelechargerUnPdfEtAucunEndpointNestAnonyme() throws Exception {
        UUID id = UUID.randomUUID();
        mvc.perform(get("/api/trainings/me/certifications/{id}/pdf", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/me/certifications/{id}/pdf", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/me/certifications/{id}/pdf", id))
                .andExpect(status().isUnauthorized());
        verifyNoInteractions(documentService);
    }

    @Test
    void indisponibiliteDeMsUserEstExposeeEn503() throws Exception {
        UUID id = UUID.randomUUID();
        when(documentService.pdfPourTitulaire(id)).thenThrow(new ServiceProfilIndisponibleException());

        mvc.perform(get("/api/trainings/me/certifications/{id}/pdf", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value(ServiceProfilIndisponibleException.CODE));
    }

    @Test
    void verificationAuthentifieeEstReserveeAuTitulaireAdminEtGestionnaire() throws Exception {
        UUID id = UUID.randomUUID();
        when(documentService.verifier(id)).thenReturn(new CertificationVerificationResponse(id, "Élodie Noël",
                "Formation", Instant.parse("2026-12-24T23:30:00Z"), LocalDate.of(2027, 12, 24), true));

        for (String role : new String[]{"APPRENANT", "FORMATEUR", "ADMIN", "GESTIONNAIRE_RESSOURCES"}) {
            mvc.perform(get("/api/trainings/certifications/{id}/verification", id)
                            .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_" + role))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.certificationId").value(id.toString()))
                    .andExpect(jsonPath("$.titulaire").value("Élodie Noël"))
                    .andExpect(jsonPath("$.formation").value("Formation"))
                    .andExpect(jsonPath("$.titulaireUserId").doesNotExist())
                    .andExpect(jsonPath("$.email").doesNotExist());
        }
        mvc.perform(get("/api/trainings/certifications/{id}/verification", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CITOYEN"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/certifications/{id}/verification", id))
                .andExpect(status().isUnauthorized());
    }
}
