package tn.esprit.rescueops.training.web;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import tn.esprit.rescueops.training.dto.InscriptionSessionResponse;
import tn.esprit.rescueops.training.dto.InscriptionHistoriqueResponse;
import tn.esprit.rescueops.training.dto.CertificationResponse;
import tn.esprit.rescueops.training.dto.EvaluationAnswerRequest;
import tn.esprit.rescueops.training.dto.EvaluationAttemptResponse;
import tn.esprit.rescueops.training.dto.EvaluationOptionResponse;
import tn.esprit.rescueops.training.dto.EvaluationQuestionResponse;
import tn.esprit.rescueops.training.dto.EvaluationResponse;
import tn.esprit.rescueops.training.dto.SimulationActionApprenantResponse;
import tn.esprit.rescueops.training.dto.SimulationExecutionProgressResponse;
import tn.esprit.rescueops.training.dto.SimulationReponseRequest;
import tn.esprit.rescueops.training.dto.SimulationScenarioApprenantResponse;
import tn.esprit.rescueops.training.dto.SimulationScenarioGestionResponse;
import tn.esprit.rescueops.training.dto.SimulationSituationApprenantResponse;
import tn.esprit.rescueops.training.dto.EvaluationResultatResponse;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.dto.TentativeEvaluationHistoriqueResponse;
import tn.esprit.rescueops.training.dto.TrainingPageResponse;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.domain.StatutExecutionSimulation;
import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;
import tn.esprit.rescueops.training.service.FormationService;
import tn.esprit.rescueops.training.service.SessionFormationService;
import tn.esprit.rescueops.training.service.CertificationDocumentService;
import tn.esprit.rescueops.training.service.CertificationEventPublisher;
import tn.esprit.rescueops.training.service.CertificationExpirationOutboxService;
import tn.esprit.rescueops.training.service.CertificationService;
import tn.esprit.rescueops.training.service.EvaluationService;
import tn.esprit.rescueops.training.service.SimulationService;
import tn.esprit.rescueops.training.service.ConsultationFormationService;
import tn.esprit.rescueops.training.service.StatistiquesService;
import tn.esprit.rescueops.training.service.SuiviPedagogiqueService;
import tn.esprit.rescueops.training.repository.StatistiquesRepository;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;

import java.time.Instant;
import java.time.LocalDate;
import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Vérifie que le squelette démarre avec la sécurité RescueOps.
 * Base, Flyway, Eureka et RabbitMQ sont désactivés ici : ce test tourne sans Docker.
 */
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
class PingControllerTest {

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
    CertificationDocumentService documentService;

    @MockitoBean
    CertificationEventPublisher certificationEventPublisher;

    @MockitoBean
    CertificationExpirationOutboxService certificationExpirationOutboxService;

    @MockitoBean
    SimulationService simulationService;

    @MockitoBean
    ConsultationFormationService consultationFormationService;

    // Contexte sans DataSource : le tableau de bord (JdbcTemplate) est remplacé comme les autres services.
    @MockitoBean
    StatistiquesService statistiquesService;

    @MockitoBean
    StatistiquesRepository statistiquesRepository;

    @MockitoBean
    SuiviPedagogiqueService suiviPedagogiqueService;

    @Test
    void sansTokenLaRequeteEstRefusee() throws Exception {
        mvc.perform(get("/api/trainings/ping"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("NON_AUTHENTIFIE"));
    }

    @Test
    void suiviPedagogiqueRespecteLesRolesApprenantFormateurEtAdmin() throws Exception {
        UUID formationId = UUID.randomUUID();
        mvc.perform(get("/api/trainings/me/progression")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/formations/{id}/progression", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isForbidden());
        org.mockito.Mockito.verifyNoInteractions(suiviPedagogiqueService);
    }

    @Test
    void erreursDeProprieteEtPublicationUtilisentLesCodesHttpDuContrat() throws Exception {
        UUID id = UUID.randomUUID();
        when(formationService.publier(id)).thenThrow(
                new org.springframework.security.access.AccessDeniedException("Propriétaire requis"));
        when(formationService.trouver(id)).thenThrow(new NotFoundException("Formation introuvable"));
        when(sessionFormationService.inscrire(id)).thenThrow(
                new BusinessRuleException("FORMATION_NON_PUBLIEE", "Formation non publiée"));
        when(evaluationService.passer(eq(id), any(EvaluationAnswerRequest.class))).thenThrow(
                new BusinessRuleException("FORMATION_NON_PUBLIEE", "Formation non publiée"));
        when(certificationService.delivrer(any())).thenThrow(
                new org.springframework.security.access.AccessDeniedException("Propriétaire requis"));

        mvc.perform(post("/api/trainings/formations/{id}/publier", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/formations/{id}", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isNotFound());
        mvc.perform(post("/api/trainings/sessions/{id}/inscriptions", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("FORMATION_NON_PUBLIEE"));
        String answer = "{\"reponses\":[{\"questionId\":\"%s\",\"optionId\":\"%s\"}]}"
                .formatted(UUID.randomUUID(), UUID.randomUUID());
        mvc.perform(post("/api/trainings/evaluations/{id}/passer", id)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT")))
                        .contentType("application/json").content(answer))
                .andExpect(status().is(422))
                .andExpect(jsonPath("$.code").value("FORMATION_NON_PUBLIEE"));
        mvc.perform(post("/api/trainings/certifications")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json")
                        .content("{\"evaluationId\":\"" + id + "\",\"titulaireUserId\":\"" + UUID.randomUUID()
                                + "\",\"valideJusquAu\":\"2027-12-31\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void routesSimulationRespectentLesRolesEtLesDtoApprenantCachentLeCorrige() throws Exception {
        UUID formationId = UUID.randomUUID();
        UUID revisionId = UUID.randomUUID();
        UUID scenarioKey = UUID.randomUUID();
        when(simulationService.creerBrouillon(eq(formationId), any())).thenReturn(
                new SimulationScenarioGestionResponse(revisionId, scenarioKey, formationId, 1, "Exercice", "Description",
                        2, StatutScenarioSimulation.BROUILLON, "formateur-test", Instant.now(), null, List.of()));
        when(simulationService.detailPourUtilisateur(revisionId)).thenReturn(new SimulationScenarioApprenantResponse(
                revisionId, scenarioKey, 1, "Exercice", "Description", 2,
                List.of(new SimulationSituationApprenantResponse(UUID.randomUUID(), 1, "Situation", "Consigne",
                        List.of(new SimulationActionApprenantResponse(UUID.randomUUID(), 1, "Option visible"))))));

        String draft = """
                {"titre":"Exercice","description":"Description","niveau":2,"situations":[]}
                """;
        mvc.perform(post("/api/trainings/formations/{formationId}/simulations", formationId)
                        .contentType("application/json").content(draft))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/trainings/formations/{formationId}/simulations", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT")))
                        .contentType("application/json").content(draft))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/trainings/formations/{formationId}/simulations", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json").content(draft))
                .andExpect(status().isCreated());

        mvc.perform(get("/api/trainings/simulations/{id}", revisionId)
                        .with(jwt().jwt(j -> j.claim("realm_access", java.util.Map.of("roles", List.of("APPRENANT"))))
                                .authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("points"))))
                .andExpect(content().string(not(containsString("feedback"))));

        mvc.perform(post("/api/trainings/simulations/{id}/executions", revisionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void repriseSimulationReserveeALApprenantEtSansCorrige() throws Exception {
        UUID executionId = UUID.randomUUID();
        UUID revisionId = UUID.randomUUID();
        String route = "/api/trainings/simulations/executions/{id}/reprise";
        when(simulationService.scenarioDeReprise(executionId)).thenReturn(new SimulationScenarioApprenantResponse(
                revisionId, UUID.randomUUID(), 1, "Exercice V1", null, 2,
                List.of(new SimulationSituationApprenantResponse(UUID.randomUUID(), 1, "Situation", "Consigne",
                        List.of(new SimulationActionApprenantResponse(UUID.randomUUID(), 1, "Option visible"),
                                new SimulationActionApprenantResponse(UUID.randomUUID(), 2, "Autre option"))))));

        mvc.perform(get(route, executionId)).andExpect(status().isUnauthorized());
        for (String role : List.of("FORMATEUR", "ADMIN", "GESTIONNAIRE_RESSOURCES")) {
            mvc.perform(get(route, executionId).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_" + role))))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get(route, executionId).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(revisionId.toString()))
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.situations[0].actions[0].libelle").value("Option visible"))
                .andExpect(content().string(not(containsString("points"))))
                .andExpect(content().string(not(containsString("feedback"))))
                .andExpect(content().string(not(containsString("scoreSur100"))));
        verify(simulationService).scenarioDeReprise(executionId);
    }

    @Test
    void repriseSimulationRefuseUneTentativeEtrangereOuTerminee() throws Exception {
        UUID autre = UUID.randomUUID();
        UUID terminee = UUID.randomUUID();
        String route = "/api/trainings/simulations/executions/{id}/reprise";
        when(simulationService.scenarioDeReprise(autre)).thenThrow(
                new org.springframework.security.access.AccessDeniedException("Autre apprenant"));
        when(simulationService.scenarioDeReprise(terminee)).thenThrow(
                new ConflictException("EXECUTION_TERMINEE", "Exécution terminée"));

        mvc.perform(get(route, autre).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isForbidden());
        mvc.perform(get(route, terminee).with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXECUTION_TERMINEE"));
    }

    @Test
    void unScoreClientNePeutPasEtreInjecteDansUneReponseSimulation() throws Exception {
        UUID executionId = UUID.randomUUID();
        UUID scenarioId = UUID.randomUUID();
        UUID stepId = UUID.randomUUID();
        UUID actionId = UUID.randomUUID();
        when(simulationService.repondre(eq(executionId), any(SimulationReponseRequest.class))).thenReturn(
                new SimulationExecutionProgressResponse(executionId, scenarioId, StatutExecutionSimulation.TERMINEE,
                        null, 0, "Feedback final", new BigDecimal("0.00"), Instant.now(), Instant.now()));
        String body = """
                {"situationId":"%s","actionId":"%s","userId":"victime","points":100,"scoreSur100":100,"reussie":true}
                """.formatted(stepId, actionId);

        mvc.perform(post("/api/trainings/simulations/executions/{id}/reponses", executionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT")))
                        .contentType("application/json").content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scoreSur100").value(0.00));
        verify(simulationService).repondre(eq(executionId), any(SimulationReponseRequest.class));
    }

    @Test
    void erreursSimulationUtilisentLesStatutsHttpDuContrat() throws Exception {
        UUID scenarioId = UUID.randomUUID();
        UUID executionId = UUID.randomUUID();
        UUID stepId = UUID.randomUUID();
        UUID actionId = UUID.randomUUID();
        String answer = "{\"situationId\":\"%s\",\"actionId\":\"%s\"}".formatted(stepId, actionId);
        when(simulationService.demarrer(scenarioId)).thenThrow(
                new BusinessRuleException("INSCRIPTION_REQUISE", "Inscription nécessaire"));
        when(simulationService.repondre(eq(executionId), any(SimulationReponseRequest.class))).thenThrow(
                new ConflictException("REPONSE_DEJA_SOUMISE", "Réponse enregistrée"));
        when(simulationService.detailPourUtilisateur(scenarioId)).thenThrow(new NotFoundException("Scénario introuvable"));

        mvc.perform(post("/api/trainings/simulations/{id}/executions", scenarioId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().is(422));
        mvc.perform(post("/api/trainings/simulations/executions/{id}/reponses", executionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT")))
                        .contentType("application/json").content(answer))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/trainings/simulations/executions/{id}/reponses", executionId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT")))
                        .contentType("application/json").content("{\"situationId\":\"" + stepId + "\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/trainings/simulations/{id}", scenarioId)
                        .with(jwt().jwt(j -> j.claim("realm_access", java.util.Map.of("roles", List.of("APPRENANT"))))
                                .authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/trainings/me/simulations?size=101")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void avecTokenLeServiceRepondEtReconnaitLUtilisateur() throws Exception {
        mvc.perform(get("/api/trainings/ping")
                        .with(jwt().jwt(j -> j.subject("utilisateur-test"))
                                .authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.service").value("ms-training"))
                .andExpect(jsonPath("$.utilisateur").value("utilisateur-test"))
                .andExpect(jsonPath("$.roles[0]").value("ROLE_FORMATEUR"));
    }

    @Test
    void unApprenantPeutSInscrireSansEnvoyerSonIdentifiant() throws Exception {
        UUID id = UUID.randomUUID();
        when(sessionFormationService.inscrire(id)).thenReturn(
                new InscriptionSessionResponse(UUID.randomUUID(), id, "apprenant-test", Instant.now()));

        mvc.perform(post("/api/trainings/sessions/{id}/inscriptions", id)
                        .with(jwt().jwt(j -> j.subject("apprenant-test"))
                                .authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.apprenantUserId").value("apprenant-test"));

        verify(sessionFormationService).inscrire(id);
    }

    @Test
    void unFormateurNePeutPasInscrireUnApprenant() throws Exception {
        mvc.perform(post("/api/trainings/sessions/{id}/inscriptions", UUID.randomUUID())
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());
    }

    @Test
    void uneInscriptionSansTokenEstRefusee() throws Exception {
        mvc.perform(post("/api/trainings/sessions/{id}/inscriptions", UUID.randomUUID()))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void uneSessionDeCapaciteNulleEstRefusee() throws Exception {
        mvc.perform(post("/api/trainings/formations/{id}/sessions", UUID.randomUUID())
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json")
                        .content("{\"dateDebut\":\"2027-01-01T10:00:00Z\",\"capacite\":0}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void uneFormationInvalideEstRefuseeAvantLeService() throws Exception {
        mvc.perform(post("/api/trainings/formations")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json")
                        .content("{\"prerequis\":\" \"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void creationEvaluationEstReserveeAuxFormateursEtAdmins() throws Exception {
        UUID formationId = UUID.randomUUID();
        UUID evaluationId = UUID.randomUUID();
        when(evaluationService.creer(eq(formationId), any())).thenReturn(
                new EvaluationResponse(evaluationId, formationId, 70, Instant.now(), List.of()));
        String body = """
                {"scoreMinimal":70,"questions":[{"enonce":"Question?","options":[
                  {"texte":"Oui","correcte":true},{"texte":"Non","correcte":false}]}]}
                """;

        mvc.perform(post("/api/trainings/formations/{id}/evaluations", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CITOYEN")))
                        .contentType("application/json").content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/trainings/formations/{id}/evaluations", formationId)
                        .contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/trainings/formations/{id}/evaluations", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json").content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(evaluationId.toString()));

        mvc.perform(post("/api/trainings/formations/{id}/evaluations", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json")
                        .content("{\"scoreMinimal\":70,\"questions\":[]}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void apprenantConsulteLeQcmSansVoirLeCorrigeEtNePeutPasSoumettreUnScore() throws Exception {
        UUID formationId = UUID.randomUUID();
        UUID evaluationId = UUID.randomUUID();
        UUID questionId = UUID.randomUUID();
        UUID optionId = UUID.randomUUID();
        when(evaluationService.trouver(evaluationId)).thenReturn(new EvaluationResponse(evaluationId, formationId,
                70, Instant.now(), List.of(new EvaluationQuestionResponse(questionId, "Question?", 1,
                List.of(new EvaluationOptionResponse(optionId, "Oui", 1))))));
        when(evaluationService.passer(eq(evaluationId), any(EvaluationAnswerRequest.class))).thenReturn(
                new EvaluationAttemptResponse(UUID.randomUUID(), evaluationId, new BigDecimal("50.00"),
                        false, Instant.now()));

        mvc.perform(get("/api/trainings/evaluations/{id}", evaluationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk())
                .andExpect(content().string(not(containsString("\"correcte\""))));

        mvc.perform(post("/api/trainings/evaluations/{id}/passer", evaluationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT")))
                        .contentType("application/json")
                        .content("{\"reponses\":[{\"questionId\":\"" + questionId
                                + "\",\"optionId\":\"" + optionId
                                + "\"}],\"scoreSur100\":100,\"reussie\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scoreSur100").value(50.00))
                .andExpect(jsonPath("$.reussie").value(false));
    }

    @Test
    void certificationEstDelivreeParFormateurEtConsultationValideReserveeAuxRessources() throws Exception {
        UUID evaluationId = UUID.randomUUID();
        UUID holderId = UUID.randomUUID();
        when(certificationService.delivrer(any())).thenReturn(new CertificationResponse(UUID.randomUUID(),
                evaluationId, UUID.randomUUID(), holderId, Instant.now(), LocalDate.now().plusDays(10), true));
        when(certificationService.certificationsValides(holderId)).thenReturn(List.of());

        mvc.perform(post("/api/trainings/certifications")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_CITOYEN")))
                        .contentType("application/json")
                        .content("{\"evaluationId\":\"" + evaluationId + "\",\"titulaireUserId\":\""
                                + holderId + "\",\"valideJusquAu\":\"" + LocalDate.now().plusDays(10) + "\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/trainings/certifications")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR")))
                        .contentType("application/json")
                        .content("{\"evaluationId\":\"" + evaluationId + "\",\"titulaireUserId\":\""
                                + holderId + "\",\"valideJusquAu\":\"" + LocalDate.now().plusDays(10) + "\"}"))
                .andExpect(status().isCreated());
        mvc.perform(get("/api/trainings/certifications/valides").param("userId", holderId.toString())
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/certifications/valides").param("userId", holderId.toString())
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_GESTIONNAIRE_RESSOURCES"))))
                .andExpect(status().isOk());
    }

    @Test
    void nouvellesLecturesFormationEtResultatsExigentLesRolesEtSontPaginees() throws Exception {
        UUID formationId = UUID.randomUUID();
        UUID evaluationId = UUID.randomUUID();
        UUID unknownEvaluationId = UUID.randomUUID();
        UUID attemptId = UUID.randomUUID();
        var formation = new FormationResponse(formationId, "Formation", "Prérequis", null, null,
                StatutFormation.BROUILLON, Instant.now());
        when(consultationFormationService.formationsGestion(0, 20)).thenReturn(
                new TrainingPageResponse<>(List.of(formation), 0, 20, 1, 1, true, true));
        when(consultationFormationService.resultatsEvaluation(evaluationId, 0, 20)).thenReturn(
                new TrainingPageResponse<>(List.of(new EvaluationResultatResponse(attemptId, evaluationId,
                        "learner-sub", new BigDecimal("80.00"), true, Instant.now())), 0, 20, 1, 1, true, true));
        when(consultationFormationService.resultatsEvaluation(unknownEvaluationId, 0, 20)).thenThrow(
                new NotFoundException("Evaluation not found"));

        mvc.perform(get("/api/trainings/formations/gestion")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].statut").value("BROUILLON"))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/trainings/formations/gestion")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/trainings/evaluations/{id}/resultats", evaluationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/evaluations/{id}/resultats", evaluationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].apprenantUserId").value("learner-sub"))
                .andExpect(jsonPath("$.content[0].reussie").value(true));
        mvc.perform(get("/api/trainings/evaluations/{id}/resultats", unknownEvaluationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void espacesMeSontReservésAuxApprenantsEtNAcceptentPasUnUserIdClient() throws Exception {
        when(consultationFormationService.inscriptionsPersonnelles(0, 20)).thenReturn(
                new TrainingPageResponse<>(List.of(new InscriptionHistoriqueResponse(UUID.randomUUID(),
                        UUID.randomUUID(), UUID.randomUUID(), "Formation", "Prérequis",
                        Instant.now(), 10, Instant.now())), 0, 20, 1, 1, true, true));
        when(consultationFormationService.evaluationsPersonnelles(0, 20)).thenReturn(
                new TrainingPageResponse<>(List.of(new TentativeEvaluationHistoriqueResponse(UUID.randomUUID(),
                        UUID.randomUUID(), UUID.randomUUID(), "Formation", 70, new BigDecimal("80.00"),
                        true, Instant.now())), 0, 20, 1, 1, true, true));
        when(consultationFormationService.certificationsPersonnelles(0, 20)).thenReturn(
                new TrainingPageResponse<>(List.of(), 0, 20, 0, 0, true, true));

        mvc.perform(get("/api/trainings/me/inscriptions").param("userId", "victime")
                        .with(jwt().jwt(j -> j.subject("learner-1"))
                                .authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].formationTitre").value("Formation"))
                .andExpect(jsonPath("$.content[0].apprenantUserId").doesNotExist());
        mvc.perform(get("/api/trainings/me/evaluations")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].scoreSur100").value(80.00));
        mvc.perform(get("/api/trainings/me/certifications")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isOk());
        mvc.perform(get("/api/trainings/me/inscriptions").param("size", "101")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_APPRENANT"))))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/trainings/me/certifications")
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_FORMATEUR"))))
                .andExpect(status().isForbidden());

        verify(consultationFormationService).inscriptionsPersonnelles(0, 20);
        verify(consultationFormationService).evaluationsPersonnelles(0, 20);
        verify(consultationFormationService).certificationsPersonnelles(0, 20);
    }

    @Test
    void consultationDesCertificationsDeFormationEstRéservéeAuFormateurEtAdmin() throws Exception {
        UUID formationId = UUID.randomUUID();
        UUID certificationId = UUID.randomUUID();
        when(consultationFormationService.certificationsFormation(formationId, 0, 20)).thenReturn(
                new TrainingPageResponse<>(List.of(new CertificationResponse(certificationId, UUID.randomUUID(),
                        formationId, UUID.randomUUID(), Instant.now(), LocalDate.now().minusDays(1), false)),
                        0, 20, 1, 1, true, true));

        mvc.perform(get("/api/trainings/formations/{id}/certifications", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_ADMIN"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].valide").value(false));
        mvc.perform(get("/api/trainings/formations/{id}/certifications", formationId)
                        .with(jwt().authorities(new SimpleGrantedAuthority("ROLE_GESTIONNAIRE_RESSOURCES"))))
                .andExpect(status().isForbidden());
    }
}
