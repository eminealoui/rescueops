package tn.esprit.rescueops.training;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.mysql.MySQLContainer;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.dto.EvaluationAnswerRequest;
import tn.esprit.rescueops.training.dto.EvaluationCreateRequest;
import tn.esprit.rescueops.training.dto.EvaluationOptionRequest;
import tn.esprit.rescueops.training.dto.EvaluationQuestionRequest;
import tn.esprit.rescueops.training.dto.CertificationCreateRequest;
import tn.esprit.rescueops.training.dto.CertificationResponse;
import tn.esprit.rescueops.training.dto.EvaluationResultatResponse;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.dto.SessionFormationRequest;
import tn.esprit.rescueops.training.dto.SimulationActionRequest;
import tn.esprit.rescueops.training.dto.SimulationReponseRequest;
import tn.esprit.rescueops.training.dto.SimulationScenarioRequest;
import tn.esprit.rescueops.training.dto.SimulationSituationRequest;
import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;
import tn.esprit.rescueops.training.domain.TypeTransitionSimulation;
import tn.esprit.rescueops.training.repository.CertificationEventOutboxRepository;
import tn.esprit.rescueops.training.repository.CertificationRepository;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;
import tn.esprit.rescueops.training.service.CertificationService;
import tn.esprit.rescueops.training.service.ConsultationFormationService;
import tn.esprit.rescueops.training.service.EvaluationService;
import tn.esprit.rescueops.training.service.FormationService;
import tn.esprit.rescueops.training.service.SessionFormationService;
import tn.esprit.rescueops.training.service.SimulationService;
import tn.esprit.rescueops.training.service.SuiviPedagogiqueService;
import tn.esprit.rescueops.training.service.UserDisplayNameResolver;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.SoftAssertions.assertSoftly;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Démarre les migrations et valide les écritures/conflits sur un vrai MySQL 8.4. */
@Testcontainers
@AutoConfigureMockMvc
@org.springframework.boot.test.context.SpringBootTest(properties = {
        "eureka.client.enabled=false",
        "spring.cloud.discovery.enabled=false",
        "spring.rabbitmq.listener.simple.auto-startup=false",
        "rescueops.training.events.enabled=false"})
class TrainingIntegrationTest {

    @Container
    @ServiceConnection
    static final MySQLContainer mysql = new MySQLContainer("mysql:8.4.13")
            .withTmpFs(Map.of("/var/lib/mysql", "rw"))
            .withStartupTimeoutSeconds(240)
            .withConnectTimeoutSeconds(240);

    @Autowired FormationService formations;
    @Autowired SessionFormationService sessions;
    @Autowired SimulationService simulations;
    @Autowired EvaluationService evaluationService;
    @Autowired CertificationService certificationService;
    @Autowired ConsultationFormationService consultationFormationService;
    @Autowired SuiviPedagogiqueService suiviPedagogique;
    @MockitoBean UserDisplayNameResolver displayNames;
    @Autowired EvaluationRepository evaluations;
    @Autowired TentativeEvaluationRepository attempts;
    @Autowired CertificationRepository certifications;
    @Autowired CertificationEventOutboxRepository outbox;
    @Autowired JdbcTemplate jdbc;
    @Autowired MockMvc mvc;

    @AfterEach
    void nettoyer() {
        SecurityContextHolder.clearContext();
        jdbc.update("DELETE FROM simulation_reponse");
        jdbc.update("DELETE FROM simulation_execution");
        jdbc.update("DELETE FROM simulation_action");
        jdbc.update("DELETE FROM simulation_situation");
        jdbc.update("DELETE FROM simulation_scenario");
        jdbc.update("DELETE FROM certification_event_outbox");
        jdbc.update("DELETE FROM certification");
        jdbc.update("DELETE FROM evaluation_attempt_answer");
        jdbc.update("DELETE FROM evaluation_attempt");
        jdbc.update("DELETE FROM evaluation_option");
        jdbc.update("DELETE FROM evaluation_question");
        jdbc.update("DELETE FROM evaluation");
        jdbc.update("DELETE FROM inscription_session");
        jdbc.update("DELETE FROM session_formation");
        jdbc.update("DELETE FROM formation");
    }

    @Test
    void lesMigrationsFlywayEtLesEntitesSontCompatibles() {
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM flyway_schema_history WHERE success = 1", Integer.class)).isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() "
                + "AND table_name = 'simulation_action' AND column_name IN ('transition_type','situation_cible_ordre')",
                Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() " +
                "AND table_name IN ('simulation_scenario','simulation_situation','simulation_action','simulation_execution','simulation_reponse')",
                Integer.class)).isEqualTo(5);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM formation", Integer.class)).isZero();
    }

    @Test
    void simulationPublieeEstInscriteVersionneeHistoriseeEtScoreeParLeServeur() {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Simulation BF-18", "Prérequis descriptif", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 10)).id();

        var draft = simulations.creerBrouillon(formationId, incompleteScenario());
        assertThatThrownBy(() -> simulations.publier(draft.scenarioKey()))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("ACTIONS_INSUFFISANTES");

        var completeDraft = simulations.enregistrerBrouillon(draft.scenarioKey(), scoreScenario());
        var published = simulations.publier(completeDraft.scenarioKey());
        assertThat(published.statut()).isEqualTo(StatutScenarioSimulation.PUBLIEE);

        String learner = UUID.randomUUID().toString();
        authentifierAvecRole(learner, "APPRENANT");
        assertThatThrownBy(() -> simulations.demarrer(published.id()))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("SCENARIO_NON_PUBLIE");
        authentifierAvecRole("formateur-1", "FORMATEUR");
        formations.publier(formationId);
        authentifierAvecRole(learner, "APPRENANT");
        assertThatThrownBy(() -> simulations.demarrer(published.id()))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("INSCRIPTION_REQUISE");
        sessions.inscrire(sessionId);

        var learnerView = simulations.detailApprenant(published.id());
        assertThat(learnerView.situations()).hasSize(2);
        assertThat(learnerView.situations().getFirst().actions()).hasSize(2);
        assertThat(java.util.Arrays.stream(learnerView.situations().getFirst().actions().getFirst()
                .getClass().getRecordComponents()).map(java.lang.reflect.RecordComponent::getName).toList())
                .doesNotContain("points", "feedback");

        var execution = simulations.demarrer(published.id());
        assertThat(execution.situationCourante()).isNotNull();
        assertThat(java.util.Arrays.stream(execution.situationCourante().actions().getFirst()
                .getClass().getRecordComponents()).map(java.lang.reflect.RecordComponent::getName).toList())
                .doesNotContain("points", "feedback");
        var step = published.situations().getFirst();
        var secondStep = published.situations().get(1);
        assertThatThrownBy(() -> simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(secondStep.id(), secondStep.actions().get(1).id())))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("ETAPE_INVALIDE");
        assertThatThrownBy(() -> simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(step.id(), secondStep.actions().get(1).id())))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("ACTION_INVALIDE");
        var intermediate = simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(step.id(), step.actions().get(1).id()));
        assertThat(intermediate.statut().name()).isEqualTo("EN_COURS");
        assertThat(intermediate.scoreSur100()).isNull();
        var result = simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(secondStep.id(), secondStep.actions().get(1).id()));
        assertThat(result.scoreSur100()).isEqualByComparingTo("66.67");
        assertThat(result.statut().name()).isEqualTo("TERMINEE");
        assertThatThrownBy(() -> simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(step.id(), step.actions().get(0).id())))
                .isInstanceOf(ConflictException.class)
                .extracting("code").isEqualTo("REPONSE_DEJA_SOUMISE");

        authentifierAvecRole("another-learner", "APPRENANT");
        assertThatThrownBy(() -> simulations.detailExecution(execution.executionId()))
                .isInstanceOf(AccessDeniedException.class);
        authentifierAvecRole("formateur-2", "FORMATEUR");
        assertThatThrownBy(() -> simulations.historiqueFormation(formationId, 0, 20))
                .isInstanceOf(AccessDeniedException.class);

        authentifierAvecRole("formateur-1", "FORMATEUR");
        var nextDraft = simulations.enregistrerBrouillon(published.scenarioKey(), scoreScenario());
        assertThat(nextDraft.revision()).isEqualTo(published.revision() + 1);
        assertThat(nextDraft.id()).isNotEqualTo(published.id());
        assertThat(simulations.detailGestion(published.id()).titre()).isEqualTo(published.titre());

        authentifierAvecRole(learner, "APPRENANT");
        var retryZero = simulations.demarrer(published.id());
        simulations.repondre(retryZero.executionId(), new SimulationReponseRequest(step.id(), step.actions().getFirst().id()));
        simulations.repondre(retryZero.executionId(), new SimulationReponseRequest(secondStep.id(), secondStep.actions().getFirst().id()));
        var retryFull = simulations.demarrer(published.id());
        simulations.repondre(retryFull.executionId(), new SimulationReponseRequest(step.id(), step.actions().get(1).id()));
        var full = simulations.repondre(retryFull.executionId(),
                new SimulationReponseRequest(secondStep.id(), secondStep.actions().get(2).id()));
        assertThat(full.scoreSur100()).isEqualByComparingTo("100.00");
        var ownHistory = simulations.historiqueApprenant(0, 2);
        assertThat(ownHistory.content()).hasSize(2);
        assertThat(ownHistory.totalElements()).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM simulation_execution", Integer.class)).isEqualTo(3);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM simulation_reponse", Integer.class)).isEqualTo(6);

        authentifierAvecRole("admin-1", "ADMIN");
        assertThat(simulations.listerPourFormation(formationId)).hasSize(2);
        assertThat(simulations.detailPourUtilisateur(published.id()))
                .isInstanceOf(tn.esprit.rescueops.training.dto.SimulationScenarioGestionResponse.class);
        assertThat(simulations.historiqueFormation(formationId, 0, 10).totalElements()).isEqualTo(3);
    }

    @Test
    void transitionsConditionnellesCalculentLeScoreSurLeCheminEtReprennentLaBonneSituation() {
        authentifierAvecRole("formateur-conditionnel", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Simulation à embranchements", "Prérequis", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 10)).id();
        var draft = simulations.creerBrouillon(formationId, parcoursConditionnel());
        var configuration = draft.situations();
        assertThat(configuration.getFirst().actions().get(0).transitionType()).isEqualTo(TypeTransitionSimulation.FIN);
        assertThat(configuration.getFirst().actions().get(1).situationCibleOrdre()).isEqualTo(2);
        var published = simulations.publier(draft.scenarioKey());
        formations.publier(formationId);

        String learner = UUID.randomUUID().toString();
        authentifierAvecRole(learner, "APPRENANT");
        sessions.inscrire(sessionId);
        var first = published.situations().get(0);
        var second = published.situations().get(1);
        var third = published.situations().get(2);
        var fourth = published.situations().get(3);

        var early = simulations.demarrer(published.id());
        var earlyEnd = simulations.repondre(early.executionId(),
                new SimulationReponseRequest(first.id(), first.actions().get(0).id()));
        assertThat(earlyEnd.statut().name()).isEqualTo("TERMINEE");
        assertThat(earlyEnd.situationCourante()).isNull();
        assertThat(earlyEnd.scoreSur100()).isEqualByComparingTo("50.00");

        var medium = simulations.demarrer(published.id());
        var nextTwo = simulations.repondre(medium.executionId(),
                new SimulationReponseRequest(first.id(), first.actions().get(1).id()));
        assertThat(nextTwo.situationCourante().id()).isEqualTo(second.id());
        assertThat(nextTwo.situationCourante().ordre()).isEqualTo(2);
        var mediumEnd = simulations.repondre(medium.executionId(),
                new SimulationReponseRequest(second.id(), second.actions().get(0).id()));
        assertThat(mediumEnd.scoreSur100()).isEqualByComparingTo("45.00");

        var longPath = simulations.demarrer(published.id());
        assertThatThrownBy(() -> simulations.repondre(longPath.executionId(),
                new SimulationReponseRequest(second.id(), second.actions().get(0).id())))
                .isInstanceOf(BusinessRuleException.class).extracting("code").isEqualTo("ETAPE_INVALIDE");
        var nextThree = simulations.repondre(longPath.executionId(),
                new SimulationReponseRequest(first.id(), first.actions().get(2).id()));
        assertThat(nextThree.situationCourante().id()).isEqualTo(third.id());
        assertThat(nextThree.situationCourante().ordre()).isEqualTo(2);
        var resume = simulations.scenarioDeReprise(longPath.executionId());
        assertThat(resume.situations()).extracting("id").containsExactly(first.id(), third.id());
        assertThat(resume.situations()).extracting("ordre").containsExactly(1, 2);

        var nextFour = simulations.repondre(longPath.executionId(),
                new SimulationReponseRequest(third.id(), third.actions().get(0).id()));
        assertThat(nextFour.situationCourante().id()).isEqualTo(fourth.id());
        assertThat(nextFour.situationCourante().ordre()).isEqualTo(3);
        var longEnd = simulations.repondre(longPath.executionId(),
                new SimulationReponseRequest(fourth.id(), fourth.actions().get(0).id()));
        assertThat(longEnd.scoreSur100()).isEqualByComparingTo("80.00");
        assertThat(simulations.detailExecution(longPath.executionId()).reponses())
                .extracting("situationId").containsExactly(first.id(), third.id(), fourth.id());
    }

    @Test
    void publicationRefuseDestinationsInvalidesCyclesEtSituationsInaccessibles() {
        authentifierAvecRole("formateur-graphes", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Validation des parcours", "Prérequis", null, null)).id();

        var cibleAbsente = new SimulationScenarioRequest("Cible absente", null, 1, List.of(
                new SimulationSituationRequest("Départ", "Choisir", 10, List.of(
                        new SimulationActionRequest("Action", "Feedback", 5, TypeTransitionSimulation.SITUATION, 2),
                        new SimulationActionRequest("Autre", "Feedback", 5)))));
        assertThatThrownBy(() -> simulations.creerBrouillon(formationId, cibleAbsente))
                .isInstanceOf(BusinessRuleException.class).extracting("code").isEqualTo("DESTINATION_INVALIDE");

        var cycle = new SimulationScenarioRequest("Cycle", null, 1, List.of(
                new SimulationSituationRequest("Une", "Choisir", 10, List.of(
                        new SimulationActionRequest("Vers deux A", "Feedback", 5, TypeTransitionSimulation.SITUATION, 2),
                        new SimulationActionRequest("Vers deux B", "Feedback", 5, TypeTransitionSimulation.SITUATION, 2))),
                new SimulationSituationRequest("Deux", "Choisir", 10, List.of(
                        new SimulationActionRequest("Retour A", "Feedback", 5, TypeTransitionSimulation.SITUATION, 1),
                        new SimulationActionRequest("Retour B", "Feedback", 5, TypeTransitionSimulation.SITUATION, 1)))));
        var cycleDraft = simulations.creerBrouillon(formationId, cycle);
        assertThatThrownBy(() -> simulations.publier(cycleDraft.scenarioKey()))
                .isInstanceOf(BusinessRuleException.class).extracting("code").isEqualTo("CYCLE_SCENARIO");

        var inaccessible = new SimulationScenarioRequest("Étape inaccessible", null, 1, List.of(
                new SimulationSituationRequest("Départ", "Choisir", 10, List.of(
                        new SimulationActionRequest("Fin A", "Feedback", 5, TypeTransitionSimulation.FIN, null),
                        new SimulationActionRequest("Fin B", "Feedback", 5, TypeTransitionSimulation.FIN, null))),
                new SimulationSituationRequest("Inaccessible", "Choisir", 10, List.of(
                        new SimulationActionRequest("Fin A", "Feedback", 5, TypeTransitionSimulation.FIN, null),
                        new SimulationActionRequest("Fin B", "Feedback", 5, TypeTransitionSimulation.FIN, null)))));
        var inaccessibleDraft = simulations.creerBrouillon(formationId, inaccessible);
        assertThatThrownBy(() -> simulations.publier(inaccessibleDraft.scenarioKey()))
                .isInstanceOf(BusinessRuleException.class).extracting("code").isEqualTo("SITUATIONS_INACCESSIBLES");
    }

    @Test
    void contratHttpAccepteLesTransitionsEtRefuseUneCibleManquante() throws Exception {
        String owner = UUID.randomUUID().toString();
        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Contrat transitions", "Prérequis", null, null)).id();
        String json = """
                {
                  "titre":"Scénario API",
                  "description":"Transitions HTTP",
                  "niveau":1,
                  "situations":[
                    {"titre":"Départ","consigne":"Choisir","pointsMax":10,"actions":[
                      {"libelle":"Continuer","feedback":"Suite","points":7,"transitionType":"SITUATION","situationCibleOrdre":2},
                      {"libelle":"Terminer","feedback":"Fin","points":2,"transitionType":"FIN"}]},
                    {"titre":"Arrivée","consigne":"Terminer","pointsMax":10,"actions":[
                      {"libelle":"Fin A","feedback":"Retour","points":10,"transitionType":"FIN"},
                      {"libelle":"Fin B","feedback":"Retour","points":0,"transitionType":"FIN"}]}
                  ]
                }
                """;
        mvc.perform(post("/api/trainings/formations/{formationId}/simulations", formationId)
                        .with(jwtDuPrincipal(owner, "FORMATEUR"))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(json))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                        "$.situations[0].actions[0].transitionType").value("SITUATION"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                        "$.situations[0].actions[0].situationCibleOrdre").value(2));

        String cibleManquante = json.replace("\"situationCibleOrdre\":2", "\"situationCibleOrdre\":null");
        mvc.perform(post("/api/trainings/formations/{formationId}/simulations", formationId)
                        .with(jwtDuPrincipal(owner, "FORMATEUR"))
                        .contentType(org.springframework.http.MediaType.APPLICATION_JSON).content(cibleManquante))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
    }

    @Test
    void bf18UnPrincipalFormateurApprenantGardeLeModeApprenantHorsDeSesFormations() throws Exception {
        String proprietaire = UUID.randomUUID().toString();
        String principal = UUID.randomUUID().toString();

        authentifierAvecRole(proprietaire, "FORMATEUR");
        UUID formationEtrangere = formations.creer(
                new FormationRequest("Formation publiée d'un autre formateur", "Pré requis", null, null)).id();
        UUID sessionEtrangere = sessions.creer(formationEtrangere,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 10)).id();
        var scenarioPublie = simulations.publier(
                simulations.creerBrouillon(formationEtrangere, scenarioAvecTitre("Scénario publié étranger")).scenarioKey());
        var scenarioBrouillon = simulations.creerBrouillon(
                formationEtrangere, scenarioAvecTitre("Brouillon étranger non visible"));
        formations.publier(formationEtrangere);

        authentifierAvecRoles(principal, "FORMATEUR", "APPRENANT");
        sessions.inscrire(sessionEtrangere);
        UUID formationPropre = formations.creer(
                new FormationRequest("Formation propre du principal multirôle", "Pré requis", null, null)).id();
        var brouillonPropre = simulations.creerBrouillon(
                formationPropre, scenarioAvecTitre("Brouillon de gestion propre"));
        var executionPersonnelle = simulations.demarrer(scenarioPublie.id());

        var listeEtrangere = mvc.perform(get("/api/trainings/formations/{formationId}/simulations", formationEtrangere)
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var detailEtranger = mvc.perform(get("/api/trainings/simulations/{scenarioRevisionId}", scenarioPublie.id())
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var detailBrouillonEtranger = mvc.perform(get(
                        "/api/trainings/simulations/{scenarioRevisionId}", scenarioBrouillon.id())
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var publicationEtrangere = mvc.perform(post(
                        "/api/trainings/simulations/{scenarioKey}/publier", scenarioBrouillon.scenarioKey())
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var demarrageNonInscrit = mvc.perform(post(
                        "/api/trainings/simulations/{scenarioRevisionId}/executions", scenarioPublie.id())
                        .with(jwtDuPrincipal(UUID.randomUUID().toString(), "FORMATEUR", "APPRENANT")))
                .andReturn();
        var resultatsEtrangers = mvc.perform(get(
                        "/api/trainings/formations/{formationId}/simulations/executions", formationEtrangere)
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var historiquePersonnel = mvc.perform(get("/api/trainings/me/simulations")
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var listePropre = mvc.perform(get("/api/trainings/formations/{formationId}/simulations", formationPropre)
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();
        var detailPropre = mvc.perform(get("/api/trainings/simulations/{scenarioRevisionId}", brouillonPropre.id())
                        .with(jwtDuPrincipal(principal, "FORMATEUR", "APPRENANT")))
                .andReturn();

        String listeEtrangereJson = listeEtrangere.getResponse().getContentAsString();
        String detailEtrangerJson = detailEtranger.getResponse().getContentAsString();
        String detailBrouillonEtrangerJson = detailBrouillonEtranger.getResponse().getContentAsString();
        String demarrageNonInscritJson = demarrageNonInscrit.getResponse().getContentAsString();
        String resultatsEtrangersJson = resultatsEtrangers.getResponse().getContentAsString();
        String historiquePersonnelJson = historiquePersonnel.getResponse().getContentAsString();
        String listePropreJson = listePropre.getResponse().getContentAsString();
        String detailPropreJson = detailPropre.getResponse().getContentAsString();

        assertSoftly(softly -> {
            softly.assertThat(listeEtrangere.getResponse().getStatus())
                    .as("GET liste des scénarios publiés d'une formation étrangère en mode apprenant")
                    .isEqualTo(200);
            softly.assertThat(listeEtrangereJson)
                    .as("la liste apprenant ne contient que le scénario publié et aucune donnée de gestion/corrigé")
                    .contains(scenarioPublie.titre())
                    .doesNotContain(scenarioBrouillon.titre(), "points", "feedback", "creePar", "creeLe");

            softly.assertThat(detailEtranger.getResponse().getStatus())
                    .as("GET détail du scénario publié étranger en mode apprenant")
                    .isEqualTo(200);
            softly.assertThat(detailEtrangerJson)
                    .as("le détail apprenant exclut barème, feedback et champs de gestion")
                    .contains(scenarioPublie.titre())
                    .doesNotContain("points", "feedback", "creePar", "creeLe", "statut");

            softly.assertThat(detailBrouillonEtranger.getResponse().getStatus())
                    .as("GET d'un brouillon étranger masqué au compte multirôle")
                    .isEqualTo(404);
            softly.assertThat(detailBrouillonEtrangerJson)
                    .as("la réponse à un brouillon étranger ne révèle aucun contenu")
                    .doesNotContain(scenarioBrouillon.titre(), "points", "feedback", "creePar");
            softly.assertThat(publicationEtrangere.getResponse().getStatus())
                    .as("POST de publication d'un brouillon étranger par le compte multirôle")
                    .isEqualTo(403);
            softly.assertThat(demarrageNonInscrit.getResponse().getStatus())
                    .as("un compte multirôle non inscrit ne peut pas démarrer le scénario")
                    .isEqualTo(422);
            softly.assertThat(demarrageNonInscritJson)
                    .as("le démarrage sans inscription conserve le contrat INSCRIPTION_REQUISE")
                    .contains("INSCRIPTION_REQUISE");

            softly.assertThat(resultatsEtrangers.getResponse().getStatus())
                    .as("GET résultats de gestion d'une formation étrangère")
                    .isEqualTo(403);

            softly.assertThat(historiquePersonnel.getResponse().getStatus())
                    .as("GET historique personnel du principal multirôle")
                    .isEqualTo(200);
            softly.assertThat(historiquePersonnelJson)
                    .as("l'historique personnel ne contient que l'exécution du principal")
                    .contains(executionPersonnelle.executionId().toString(), principal)
                    .contains("\"totalElements\":1");

            softly.assertThat(listePropre.getResponse().getStatus())
                    .as("GET liste de sa propre formation en mode gestion")
                    .isEqualTo(200);
            softly.assertThat(listePropreJson)
                    .as("le formateur conserve la visibilité du brouillon de sa propre formation")
                    .contains(brouillonPropre.titre());
            softly.assertThat(detailPropre.getResponse().getStatus())
                    .as("GET détail de gestion de son propre brouillon")
                    .isEqualTo(200);
            softly.assertThat(detailPropreJson)
                    .as("le formateur conserve les champs de gestion et le barème de son propre brouillon")
                    .contains("\"creePar\":\"" + principal + "\"", "points", "BROUILLON");
        });
    }

    @Test
    void publicationsEtDoublesReponsesConcurrentesSontSerialisees() throws Exception {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Simulation concurrence", "Prérequis", null, null)).id();
        formations.publier(formationId);
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 10)).id();
        var first = simulations.creerBrouillon(formationId, scoreScenario());
        simulations.publier(first.scenarioKey());

        var pool = Executors.newFixedThreadPool(2);
        CountDownLatch draftGate = new CountDownLatch(1);
        var draftFutures = List.of(pool.submit(() -> {
            draftGate.await(); authentifierAvecRole("formateur-1", "FORMATEUR");
            try { return simulations.enregistrerBrouillon(first.scenarioKey(), scoreScenario()).id(); }
            catch (ConflictException conflict) { return null; }
            finally { SecurityContextHolder.clearContext(); }
        }), pool.submit(() -> {
            draftGate.await(); authentifierAvecRole("formateur-1", "FORMATEUR");
            try { return simulations.enregistrerBrouillon(first.scenarioKey(), scoreScenario()).id(); }
            catch (ConflictException conflict) { return null; }
            finally { SecurityContextHolder.clearContext(); }
        }));
        draftGate.countDown();
        UUID draftId1 = draftFutures.get(0).get(30, TimeUnit.SECONDS);
        UUID draftId2 = draftFutures.get(1).get(30, TimeUnit.SECONDS);
        assertThat(draftId1 != null || draftId2 != null).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM simulation_scenario WHERE scenario_key = UUID_TO_BIN(?) " +
                "AND statut = 'BROUILLON'", Integer.class, first.scenarioKey().toString())).isEqualTo(1);

        CountDownLatch publishGate = new CountDownLatch(1);
        var publishFutures = List.of(pool.submit(() -> {
            publishGate.await(); authentifierAvecRole("formateur-1", "FORMATEUR");
            try { simulations.publier(first.scenarioKey()); return true; }
            catch (ConflictException conflict) { return false; }
            finally { SecurityContextHolder.clearContext(); }
        }), pool.submit(() -> {
            publishGate.await(); authentifierAvecRole("formateur-1", "FORMATEUR");
            try { simulations.publier(first.scenarioKey()); return true; }
            catch (ConflictException conflict) { return false; }
            finally { SecurityContextHolder.clearContext(); }
        }));
        publishGate.countDown();
        assertThat(publishFutures.get(0).get(30, TimeUnit.SECONDS)
                ^ publishFutures.get(1).get(30, TimeUnit.SECONDS)).isTrue();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM simulation_scenario WHERE scenario_key = UUID_TO_BIN(?) " +
                "AND statut = 'PUBLIEE'", Integer.class, first.scenarioKey().toString())).isEqualTo(1);

        UUID revisionId = jdbc.queryForObject("SELECT BIN_TO_UUID(id) FROM simulation_scenario WHERE scenario_key = UUID_TO_BIN(?) " +
                "AND statut = 'PUBLIEE'", (rs, row) -> UUID.fromString(rs.getString(1)), first.scenarioKey().toString());
        String learner = UUID.randomUUID().toString();
        authentifierAvecRole(learner, "APPRENANT");
        sessions.inscrire(sessionId);
        var execution = simulations.demarrer(revisionId);
        var currentStepId = execution.situationCourante().id();
        UUID firstActionId = execution.situationCourante().actions().getFirst().id();
        var responseGate = new CountDownLatch(1);
        var responseFutures = List.of(pool.submit(() -> {
            responseGate.await(); authentifierAvecRole(learner, "APPRENANT");
            try { simulations.repondre(execution.executionId(), new SimulationReponseRequest(currentStepId, firstActionId)); return true; }
            catch (ConflictException conflict) { return false; }
            finally { SecurityContextHolder.clearContext(); }
        }), pool.submit(() -> {
            responseGate.await(); authentifierAvecRole(learner, "APPRENANT");
            try { simulations.repondre(execution.executionId(), new SimulationReponseRequest(currentStepId, firstActionId)); return true; }
            catch (ConflictException conflict) { return false; }
            finally { SecurityContextHolder.clearContext(); }
        }));
        responseGate.countDown();
        assertThat(responseFutures.get(0).get(30, TimeUnit.SECONDS)
                ^ responseFutures.get(1).get(30, TimeUnit.SECONDS)).isTrue();
        pool.shutdownNow();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM simulation_reponse WHERE execution_id = UUID_TO_BIN(?)",
                Integer.class, execution.executionId().toString())).isEqualTo(1);
    }

    @Test
    void sqlEtServiceRefusentLesPointsHorsLimiteEtLesAssociationsIncoherentes() {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Simulation contraintes", "Prérequis", null, null)).id();
        var invalidPoints = new SimulationScenarioRequest("Points invalides", "", 1, List.of(
                new SimulationSituationRequest("Étape", "Consigne", 1, List.of(
                        new SimulationActionRequest("Action A", "Feedback", 2),
                        new SimulationActionRequest("Action B", "Feedback", 0)))));
        assertThatThrownBy(() -> simulations.creerBrouillon(formationId, invalidPoints))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("POINTS_ACTION_INCOHERENTS");

        formations.publier(formationId);
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 10)).id();
        var published = simulations.publier(simulations.creerBrouillon(formationId, scoreScenario()).scenarioKey());
        String learner = UUID.randomUUID().toString();
        authentifierAvecRole(learner, "APPRENANT");
        sessions.inscrire(sessionId);
        var execution = simulations.demarrer(published.id());
        var firstStep = published.situations().getFirst();
        var foreignAction = published.situations().get(1).actions().getFirst();

        assertThatThrownBy(() -> jdbc.update("UPDATE simulation_action SET points = 101 WHERE id = UUID_TO_BIN(?)",
                firstStep.actions().getFirst().id().toString())).isInstanceOf(DataAccessException.class);

        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO simulation_reponse
                (id, execution_id, scenario_revision_id, situation_id, action_id, ordre, points_obtenus, repondue_le)
                VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), UUID_TO_BIN(?), UUID_TO_BIN(?), UUID_TO_BIN(?), 1, 0, CURRENT_TIMESTAMP(6))
                """, UUID.randomUUID().toString(), execution.executionId().toString(), published.id().toString(),
                firstStep.id().toString(), foreignAction.id().toString()))
                .isInstanceOf(DataAccessException.class);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM simulation_reponse WHERE execution_id = UUID_TO_BIN(?)",
                Integer.class, execution.executionId().toString())).isZero();
    }

    @Test
    void uneExecutionEnCoursSeTermineSurSaRevisionArchiveeEtGardeSonHistorique() {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Simulation version historique", "Prérequis", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 10)).id();
        var revision1 = simulations.publier(simulations.creerBrouillon(formationId, scoreScenario()).scenarioKey());
        formations.publier(formationId);

        String learner = UUID.randomUUID().toString();
        authentifierAvecRole(learner, "APPRENANT");
        sessions.inscrire(sessionId);
        var execution = simulations.demarrer(revision1.id());
        var oldStep1 = revision1.situations().getFirst();
        var oldStep2 = revision1.situations().get(1);
        var firstAnswer = simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(oldStep1.id(), oldStep1.actions().get(1).id()));
        assertThat(firstAnswer.statut().name()).isEqualTo("EN_COURS");
        var interrupted = simulations.detailExecution(execution.executionId());
        var original = simulations.detailApprenant(revision1.id());
        assertThat(simulations.scenarioDeReprise(execution.executionId())).isEqualTo(original);

        authentifierAvecRole("formateur-1", "FORMATEUR");
        var shorterScenario = new SimulationScenarioRequest("Version 2", null, 1,
                List.of(scoreScenario().situations().getFirst()));
        var revision2Draft = simulations.enregistrerBrouillon(revision1.scenarioKey(), shorterScenario);
        var revision2 = simulations.publier(revision2Draft.scenarioKey());
        assertThat(revision2.revision()).isEqualTo(2);
        assertThat(simulations.detailGestion(revision1.id()).statut()).isEqualTo(StatutScenarioSimulation.ARCHIVEE);

        authentifierAvecRole(UUID.randomUUID().toString(), "APPRENANT");
        sessions.inscrire(sessionId);
        assertThatThrownBy(() -> simulations.scenarioDeReprise(execution.executionId()))
                .isInstanceOf(AccessDeniedException.class);

        authentifierAvecRole(learner, "APPRENANT");
        assertThatThrownBy(() -> simulations.detailApprenant(revision1.id())).isInstanceOf(NotFoundException.class);
        assertThatThrownBy(() -> simulations.demarrer(revision1.id()))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("SCENARIO_NON_PUBLIE");
        var resumed = simulations.scenarioDeReprise(execution.executionId());
        assertThat(resumed).isEqualTo(original);
        assertThat(simulations.detailExecution(execution.executionId())).isEqualTo(interrupted);
        assertThat(simulations.historiqueApprenant(0, 10).totalElements()).isEqualTo(1);
        var nextStep = resumed.situations().get(interrupted.reponses().size());
        assertThat(nextStep.id()).isEqualTo(oldStep2.id());
        var completed = simulations.repondre(execution.executionId(),
                new SimulationReponseRequest(nextStep.id(), nextStep.actions().get(2).id()));
        assertThat(completed.scoreSur100()).isEqualByComparingTo("100.00");
        assertThatThrownBy(() -> simulations.scenarioDeReprise(execution.executionId()))
                .isInstanceOf(ConflictException.class)
                .extracting("code").isEqualTo("EXECUTION_TERMINEE");
        var history = simulations.detailExecution(execution.executionId());
        assertThat(history.scenarioRevisionId()).isEqualTo(revision1.id());
        assertThat(history.revision()).isEqualTo(1);
        assertThat(history.reponses()).hasSize(2);
        assertThat(history.reponses().getFirst()).isEqualTo(interrupted.reponses().getFirst());
        assertThatThrownBy(() -> simulations.demarrer(revision1.id()))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("SCENARIO_NON_PUBLIE");
        assertThat(simulations.demarrer(revision2.id()).scenarioRevisionId()).isEqualTo(revision2.id());
    }

    private static SimulationScenarioRequest parcoursConditionnel() {
        return new SimulationScenarioRequest("Parcours conditionnel", "Trois décisions possibles", 2, List.of(
                new SimulationSituationRequest("Choisir une stratégie", "Quel niveau d'intervention adopter ?", 10, List.of(
                        new SimulationActionRequest("Terminer immédiatement", "Feedback court", 5, TypeTransitionSimulation.FIN, null),
                        new SimulationActionRequest("Évaluer la situation", "Feedback intermédiaire", 8, TypeTransitionSimulation.SITUATION, 2),
                        new SimulationActionRequest("Sécuriser la zone", "Feedback approfondi", 3, TypeTransitionSimulation.SITUATION, 3))),
                new SimulationSituationRequest("Confirmer les besoins", "Valider les moyens nécessaires.", 10, List.of(
                        new SimulationActionRequest("Conclure", "Fin intermédiaire", 1, TypeTransitionSimulation.FIN, null),
                        new SimulationActionRequest("Poursuivre", "Suite détaillée", 7, TypeTransitionSimulation.SITUATION, 4))),
                new SimulationSituationRequest("Coordonner les renforts", "Choisir la coordination.", 10, List.of(
                        new SimulationActionRequest("Transmettre la demande", "Coordination prise en compte", 9, TypeTransitionSimulation.SITUATION, 4),
                        new SimulationActionRequest("Conclure", "Fin anticipée", 2, TypeTransitionSimulation.FIN, null))),
                new SimulationSituationRequest("Bilan d'intervention", "Terminer la simulation.", 20, List.of(
                        new SimulationActionRequest("Bilan complet", "Retour détaillé", 20, TypeTransitionSimulation.FIN, null),
                        new SimulationActionRequest("Bilan partiel", "Retour partiel", 5, TypeTransitionSimulation.FIN, null)))));
    }

    private static SimulationScenarioRequest scoreScenario() {
        return new SimulationScenarioRequest("Scénario test", "Description", 1, List.of(
                new SimulationSituationRequest("Étape 1", "Choisir une action", 1, List.of(
                        new SimulationActionRequest("Aucune action", "Feedback zéro", 0),
                        new SimulationActionRequest("Action complète", "Feedback complet", 1))),
                new SimulationSituationRequest("Étape 2", "Choisir la suite", 2, List.of(
                        new SimulationActionRequest("Aucune action", "Feedback zéro", 0),
                        new SimulationActionRequest("Action partielle", "Feedback partiel", 1),
                        new SimulationActionRequest("Action complète", "Feedback complet", 2)))));
    }

    private static SimulationScenarioRequest scenarioAvecTitre(String titre) {
        SimulationScenarioRequest scenario = scoreScenario();
        return new SimulationScenarioRequest(titre, scenario.description(), scenario.niveau(), scenario.situations());
    }

    private static SimulationScenarioRequest incompleteScenario() {
        return new SimulationScenarioRequest("Brouillon incomplet", "Description", 1, List.of(
                new SimulationSituationRequest("Étape 1", "À compléter", 1, List.of(
                        new SimulationActionRequest("Une seule action", "Feedback", 0)))));
    }

    @Test
    void uneSessionNeDepassePasSaCapaciteSousConcurrence() throws Exception {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Formation de test", "Prérequis de test", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 2)).id();
        formations.publier(formationId);

        int participants = 8;
        var pool = Executors.newFixedThreadPool(participants);
        CountDownLatch start = new CountDownLatch(1);
        List<java.util.concurrent.Future<Boolean>> futures = new ArrayList<>();
        for (int i = 0; i < participants; i++) {
            String userId = "learner-" + i;
            futures.add(pool.submit(() -> {
                start.await();
                authentifierAvecRole(userId, "APPRENANT");
                try {
                    sessions.inscrire(sessionId);
                    return true;
                } catch (ConflictException full) {
                    return false;
                } finally {
                    SecurityContextHolder.clearContext();
                }
            }));
        }
        start.countDown();
        List<Boolean> outcomes = new ArrayList<>();
        for (var future : futures) {
            outcomes.add(future.get(30, TimeUnit.SECONDS));
        }
        pool.shutdown();

        assertThat(outcomes).filteredOn(Boolean::booleanValue).hasSize(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM inscription_session WHERE session_id = UUID_TO_BIN(?)",
                Integer.class, sessionId.toString())).isEqualTo(2);
    }

    @Test
    void qcmTentativeCertificationEtOutboxSontPersistes() {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Formation QCM", "Prérequis descriptif", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 2)).id();
        formations.publier(formationId);

        UUID learnerId = UUID.randomUUID();
        authentifierAvecRole(learnerId.toString(), "APPRENANT");
        sessions.inscrire(sessionId);
        authentifierAvecRole("formateur-1", "FORMATEUR");
        var evaluation = evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question 1", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false))),
                new EvaluationQuestionRequest("Question 2", List.of(
                        new EvaluationOptionRequest("Incorrecte", false),
                        new EvaluationOptionRequest("Correcte", true))))));

        authentifierAvecRole(learnerId.toString(), "APPRENANT");
        var attempt = evaluationService.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().get(0).id(),
                        evaluation.questions().get(0).options().get(0).id()),
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().get(1).id(),
                        evaluation.questions().get(1).options().get(1).id()))));

        authentifierAvecRole("formateur-1", "FORMATEUR");
        certificationService.delivrer(new CertificationCreateRequest(evaluation.id(), learnerId,
                java.time.LocalDate.now(java.time.Clock.systemUTC()).plusDays(30)));

        assertThat(attempt.scoreSur100()).isEqualByComparingTo("100.00");
        assertThat(attempt.reussie()).isTrue();
        assertThat(evaluations.count()).isEqualTo(1);
        assertThat(attempts.count()).isEqualTo(1);
        assertThat(certifications.count()).isEqualTo(1);
        assertThat(outbox.count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM evaluation_attempt_answer", Integer.class)).isEqualTo(2);
    }

    @Test
    void suiviPedagogiqueCalculeLesEtapesApplicablesEtRespecteLePerimetreFormateur() {
        String owner = UUID.randomUUID().toString();
        String learner = UUID.randomUUID().toString();
        String otherOwner = UUID.randomUUID().toString();

        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Coordination PIDEV", "Initiation aux secours", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-02-01T10:00:00Z"), 10)).id();
        formations.publier(formationId);
        var evaluation = evaluationService.creer(formationId, new EvaluationCreateRequest(70, List.of(
                new EvaluationQuestionRequest("Quelle est la première priorité ?", List.of(
                        new EvaluationOptionRequest("Sécuriser la zone", true),
                        new EvaluationOptionRequest("Déplacer immédiatement la victime", false))))));
        var scenario = simulations.publier(simulations.creerBrouillon(formationId, scoreScenario()).scenarioKey());

        authentifierAvecRole(learner, "APPRENANT");
        sessions.inscrire(sessionId);
        var attempt = evaluationService.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().getFirst().id(),
                        evaluation.questions().getFirst().options().getFirst().id()))));
        var execution = simulations.demarrer(scenario.id());
        when(displayNames.resolveOrNull(learner)).thenReturn("Amina Diallo");

        var personal = suiviPedagogique.progressionPersonnelle(0, 20);
        assertThat(personal.content()).hasSize(1);
        var progression = personal.content().getFirst();
        assertThat(progression.etapesApplicables()).isEqualTo(2);
        assertThat(progression.etapesAccomplies()).isEqualTo(1);
        assertThat(progression.progressionPourcent()).isEqualByComparingTo("50.00");
        assertThat(progression.inscriptions()).hasSize(1);
        assertThat(progression.etapes()).anySatisfy(step -> {
            assertThat(step.type().name()).isEqualTo("EVALUATION");
            assertThat(step.reussie()).isTrue();
            assertThat(step.dernierScoreSur100()).isEqualByComparingTo(attempt.scoreSur100());
        });
        assertThat(progression.etapes()).anySatisfy(step -> {
            assertThat(step.type().name()).isEqualTo("SIMULATION");
            assertThat(step.statut().name()).isEqualTo("EN_COURS");
            assertThat(step.executionEnCoursId()).isEqualTo(execution.executionId());
        });
        assertThat(progression.certifications()).anySatisfy(condition ->
                assertThat(condition.statut().name()).isEqualTo("A_DELIVRER"));

        authentifierAvecRole(owner, "FORMATEUR");
        UUID sansEtapeId = formations.creer(new FormationRequest("Formation sans activité", "Aucun prérequis", null, null)).id();
        UUID sansEtapeSession = sessions.creer(sansEtapeId,
                new SessionFormationRequest(Instant.parse("2099-02-02T10:00:00Z"), 10)).id();
        formations.publier(sansEtapeId);
        authentifierAvecRole(learner, "APPRENANT");
        sessions.inscrire(sansEtapeSession);
        var completePersonal = suiviPedagogique.progressionPersonnelle(0, 20);
        assertThat(completePersonal.content()).hasSize(2);
        assertThat(completePersonal.content().stream()
                .filter(item -> item.formationId().equals(sansEtapeId)).findFirst().orElseThrow().progressionPourcent())
                .isNull();

        authentifierAvecRole(owner, "FORMATEUR");
        var managed = suiviPedagogique.progressionFormation(formationId, 0, 100);
        assertThat(managed.totalElements()).isEqualTo(1);
        assertThat(managed.content().getFirst().apprenantDisplayName()).isEqualTo("Amina Diallo");
        assertThat(managed.content().getFirst().progression().progressionPourcent()).isEqualByComparingTo("50.00");

        authentifierAvecRole(otherOwner, "FORMATEUR");
        assertThatThrownBy(() -> suiviPedagogique.progressionFormation(formationId, 0, 100))
                .isInstanceOf(AccessDeniedException.class);
        authentifierAvecRole(learner, "APPRENANT");
        assertThatThrownBy(() -> suiviPedagogique.progressionFormation(formationId, 0, 100))
                .isInstanceOf(AccessDeniedException.class);
        authentifierAvecRole(UUID.randomUUID().toString(), "ADMIN");
        assertThat(suiviPedagogique.progressionFormation(formationId, 0, 100).totalElements()).isEqualTo(1);
    }

    @Test
    void endpointsSuiviPedagogiqueRespectentLesRolesEtLePerimetreHttp() throws Exception {
        String owner = UUID.randomUUID().toString();
        String otherOwner = UUID.randomUUID().toString();
        String learner = UUID.randomUUID().toString();
        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Suivi avec autorisations", "", null, null)).id();

        mvc.perform(get("/api/trainings/me/progression")
                        .with(jwtDuPrincipal(learner, "APPRENANT")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/trainings/me/progression")
                        .with(jwtDuPrincipal(owner, "FORMATEUR")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/formations/{formationId}/progression", formationId)
                        .with(jwtDuPrincipal(owner, "FORMATEUR")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/trainings/formations/{formationId}/progression", formationId)
                        .with(jwtDuPrincipal(otherOwner, "FORMATEUR")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/formations/{formationId}/progression", formationId)
                        .with(jwtDuPrincipal(learner, "APPRENANT")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/trainings/formations/{formationId}/progression", formationId)
                        .with(jwtDuPrincipal(UUID.randomUUID().toString(), "ADMIN")))
                .andExpect(status().isOk());
    }

    @Test
    void nouveauxHistoriquesSontPaginesEtLimitesAuSujetEtAuProprietaire() {
        String owner = UUID.randomUUID().toString();
        String otherOwner = UUID.randomUUID().toString();
        UUID learner = UUID.randomUUID();
        UUID otherLearner = UUID.randomUUID();

        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Historique privé", "Prérequis", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-02-01T10:00:00Z"), 10)).id();
        formations.publier(formationId);

        authentifierAvecRole(learner.toString(), "APPRENANT");
        sessions.inscrire(sessionId);

        authentifierAvecRole(owner, "FORMATEUR");
        var evaluation = evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question de suivi", List.of(
                        new EvaluationOptionRequest("Bonne réponse", true),
                        new EvaluationOptionRequest("Mauvaise réponse", false))))));

        authentifierAvecRole(learner.toString(), "APPRENANT");
        var success = evaluationService.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().getFirst().id(),
                        evaluation.questions().getFirst().options().getFirst().id()))));
        var failure = evaluationService.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().getFirst().id(),
                        evaluation.questions().getFirst().options().get(1).id()))));
        assertThat(success.reussie()).isTrue();
        assertThat(failure.reussie()).isFalse();

        authentifierAvecRole(owner, "FORMATEUR");
        certificationService.delivrer(new CertificationCreateRequest(evaluation.id(), learner,
                java.time.LocalDate.now(java.time.Clock.systemUTC()).plusDays(30)));
        jdbc.update("""
                INSERT INTO certification
                    (id, evaluation_id, titulaire_user_id, date_delivrance, valide_jusqu_au, version)
                VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, UTC_TIMESTAMP(6), DATE_SUB(UTC_DATE(), INTERVAL 1 DAY), 0)
                """, UUID.randomUUID().toString(), evaluation.id().toString(), learner.toString());

        authentifierAvecRole(owner, "FORMATEUR");
        var managedPage = consultationFormationService.formationsGestion(0, 1);
        assertThat(managedPage.totalElements()).isEqualTo(1);
        assertThat(managedPage.content()).extracting(FormationResponse::id).containsExactly(formationId);
        assertThat(consultationFormationService.resultatsEvaluation(evaluation.id(), 0, 1).totalElements()).isEqualTo(2);
        var firstResultsPage = consultationFormationService.resultatsEvaluation(evaluation.id(), 0, 1);
        var secondResultsPage = consultationFormationService.resultatsEvaluation(evaluation.id(), 1, 1);
        assertThat(firstResultsPage.content().getFirst().id()).isNotEqualTo(secondResultsPage.content().getFirst().id());
        assertThat(java.util.stream.Stream.concat(firstResultsPage.content().stream(), secondResultsPage.content().stream())
                .map(EvaluationResultatResponse::apprenantUserId).distinct()).containsExactly(learner.toString());

        var trainerCerts = consultationFormationService.certificationsFormation(formationId, 0, 20);
        assertThat(trainerCerts.content()).hasSize(2);
        assertThat(trainerCerts.content()).extracting(CertificationResponse::valide)
                .containsExactlyInAnyOrder(true, false);

        authentifierAvecRole(otherOwner, "FORMATEUR");
        UUID otherFormation = formations.creer(new FormationRequest("Autre propriétaire", "", null, null)).id();
        assertThat(consultationFormationService.formationsGestion(0, 20).content())
                .extracting(FormationResponse::id).containsExactly(otherFormation);
        assertThatThrownBy(() -> consultationFormationService.resultatsEvaluation(evaluation.id(), 0, 20))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> consultationFormationService.certificationsFormation(formationId, 0, 20))
                .isInstanceOf(AccessDeniedException.class);

        authentifierAvecRole(learner.toString(), "APPRENANT");
        var myInscriptions = consultationFormationService.inscriptionsPersonnelles(0, 20);
        assertThat(myInscriptions.content()).hasSize(1);
        assertThat(myInscriptions.content().getFirst().formationId()).isEqualTo(formationId);
        assertThat(consultationFormationService.evaluationsPersonnelles(0, 1).totalElements()).isEqualTo(2);
        var myCertifications = consultationFormationService.certificationsPersonnelles(0, 20);
        assertThat(myCertifications.content()).extracting(CertificationResponse::valide)
                .containsExactlyInAnyOrder(true, false);

        authentifierAvecRole(otherLearner.toString(), "APPRENANT");
        assertThat(consultationFormationService.inscriptionsPersonnelles(0, 20).content()).isEmpty();
        assertThat(consultationFormationService.evaluationsPersonnelles(0, 20).content()).isEmpty();
        assertThat(consultationFormationService.certificationsPersonnelles(0, 20).content()).isEmpty();

        authentifierAvecRoles(learner.toString(), "APPRENANT", "FORMATEUR");
        assertThat(consultationFormationService.evaluationsPersonnelles(0, 20).content()).hasSize(2);
        assertThat(consultationFormationService.formationsGestion(0, 20).content()).isEmpty();
        assertThatThrownBy(() -> consultationFormationService.resultatsEvaluation(evaluation.id(), 0, 20))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> consultationFormationService.inscriptionsPersonnelles(0, 101))
                .isInstanceOf(tn.esprit.rescueops.common.error.BadRequestException.class)
                .extracting("code").isEqualTo("PAGINATION_INVALIDE");
    }

    @Test
    void proprietaireAdminEtApprenantOntLesAccesAttendusAuxFormationsEtRessources() {
        String owner = UUID.randomUUID().toString();
        String otherTrainer = UUID.randomUUID().toString();
        String learner = UUID.randomUUID().toString();

        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Brouillon protégé", "Prérequis descriptif", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-03-01T10:00:00Z"), 10)).id();
        var evaluation = evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false))))));

        authentifierAvecRole(otherTrainer, "FORMATEUR");
        assertThatThrownBy(() -> formations.publier(formationId)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-03-02T10:00:00Z"), 10)))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Intrusion", List.of(
                        new EvaluationOptionRequest("A", true), new EvaluationOptionRequest("B", false)))))))
                .isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> formations.trouver(formationId))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);
        assertThatThrownBy(() -> sessions.listerPourFormation(formationId))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);
        assertThatThrownBy(() -> sessions.trouver(sessionId))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);
        assertThatThrownBy(() -> evaluationService.listerPourFormation(formationId))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);
        assertThatThrownBy(() -> evaluationService.trouver(evaluation.id()))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);

        String admin = UUID.randomUUID().toString();
        authentifierAvecRole(admin, "ADMIN");
        assertThat(formations.trouver(formationId).id()).isEqualTo(formationId);
        assertThat(sessions.listerPourFormation(formationId)).hasSize(1);
        assertThat(evaluationService.trouver(evaluation.id()).id()).isEqualTo(evaluation.id());
        assertThat(sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-03-02T10:00:00Z"), 10)).id()).isNotNull();
        assertThat(evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question admin", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false)))))).id()).isNotNull();

        authentifierAvecRole(learner, "APPRENANT");
        assertThatThrownBy(() -> formations.trouver(formationId))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);
        assertThatThrownBy(() -> sessions.trouver(sessionId))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);
        assertThatThrownBy(() -> evaluationService.trouver(evaluation.id()))
                .isInstanceOf(tn.esprit.rescueops.common.error.NotFoundException.class);

        authentifierAvecRole(owner, "FORMATEUR");
        formations.publier(formationId);
        authentifierAvecRole(learner, "APPRENANT");
        assertThat(formations.trouver(formationId).statut().name()).isEqualTo("PUBLIEE");
        assertThat(sessions.trouver(sessionId).id()).isEqualTo(sessionId);
        assertThat(evaluationService.trouver(evaluation.id()).id()).isEqualTo(evaluation.id());
        authentifierAvecRole(otherTrainer, "FORMATEUR");
        assertThat(formations.trouver(formationId).id()).isEqualTo(formationId);
        assertThat(sessions.listerPourFormation(formationId)).hasSize(2);
        assertThat(evaluationService.listerPourFormation(formationId)).hasSize(2);

        authentifierAvecRoles(UUID.randomUUID().toString(), "ADMIN", "APPRENANT");
        assertThat(formations.trouver(formationId).id()).isEqualTo(formationId);
    }

    @Test
    void inscriptionEtQcmSontRefusesSurBrouillonEtAdminMultiRoleGardeLaPriorite() {
        String owner = UUID.randomUUID().toString();
        UUID learner = UUID.randomUUID();
        String adminLearner = UUID.randomUUID().toString();

        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Formation privée", "Prérequis", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-04-01T10:00:00Z"), 10)).id();
        var evaluation = evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false))))));
        var answer = new EvaluationAnswerRequest(List.of(new EvaluationAnswerRequest.SelectedAnswerRequest(
                evaluation.questions().getFirst().id(), evaluation.questions().getFirst().options().getFirst().id())));

        authentifierAvecRole(learner.toString(), "APPRENANT");
        assertThatThrownBy(() -> sessions.inscrire(sessionId))
                .isInstanceOf(BusinessRuleException.class).extracting("code").isEqualTo("FORMATION_NON_PUBLIEE");
        assertThatThrownBy(() -> evaluationService.passer(evaluation.id(), answer))
                .isInstanceOf(BusinessRuleException.class).extracting("code").isEqualTo("FORMATION_NON_PUBLIEE");
        assertThat(attempts.count()).isZero();

        authentifierAvecRoles(adminLearner, "ADMIN", "APPRENANT");
        sessions.inscrire(sessionId);
        assertThat(evaluationService.passer(evaluation.id(), answer).reussie()).isTrue();

        authentifierAvecRole(owner, "FORMATEUR");
        formations.publier(formationId);
        authentifierAvecRole(learner.toString(), "APPRENANT");
        sessions.inscrire(sessionId);
        assertThat(evaluationService.passer(evaluation.id(), answer).reussie()).isTrue();
        assertThat(attempts.count()).isEqualTo(2);
    }

    @Test
    void delivranceCertificationExigeProprieteEtNeCreePasDOutboxEnCasDeRefus() {
        String owner = UUID.randomUUID().toString();
        String otherTrainer = UUID.randomUUID().toString();
        UUID learner = UUID.randomUUID();

        authentifierAvecRole(owner, "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Certification privée", "Prérequis", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-05-01T10:00:00Z"), 10)).id();
        var evaluation = evaluationService.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false))))));
        formations.publier(formationId);

        authentifierAvecRole(learner.toString(), "APPRENANT");
        sessions.inscrire(sessionId);
        evaluationService.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().getFirst().id(),
                        evaluation.questions().getFirst().options().getFirst().id()))));
        var request = new CertificationCreateRequest(evaluation.id(), learner,
                java.time.LocalDate.now(java.time.Clock.systemUTC()).plusDays(30));

        authentifierAvecRole(otherTrainer, "FORMATEUR");
        assertThatThrownBy(() -> certificationService.delivrer(request)).isInstanceOf(AccessDeniedException.class);
        assertThat(certifications.count()).isZero();
        assertThat(outbox.count()).isZero();

        authentifierAvecRole(owner, "FORMATEUR");
        assertThat(certificationService.delivrer(request).titulaireUserId()).isEqualTo(learner);
        assertThat(certifications.count()).isEqualTo(1);
        assertThat(outbox.count()).isEqualTo(1);
    }

    private static void authentifierAvecRole(String subject, String role) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("integration-token")
                .header("alg", "none")
                .subject(subject)
                .claim("realm_access", java.util.Map.of("roles", List.of(role)))
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt,
                List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role))));
    }

    private static void authentifierAvecRoles(String subject, String... roles) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("integration-token")
                .header("alg", "none")
                .subject(subject)
                .claim("realm_access", java.util.Map.of("roles", List.of(roles)))
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .build();
        var authorities = java.util.Arrays.stream(roles)
                .map(role -> new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role))
                .toList();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt, authorities));
    }

    private static RequestPostProcessor jwtDuPrincipal(String subject, String... roles) {
        return jwt().jwt(token -> token.subject(subject)
                        .claim("realm_access", Map.of("roles", List.of(roles))))
                .authorities(java.util.Arrays.stream(roles)
                        .<org.springframework.security.core.GrantedAuthority>map(role ->
                                new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role))
                        .toList());
    }
}
