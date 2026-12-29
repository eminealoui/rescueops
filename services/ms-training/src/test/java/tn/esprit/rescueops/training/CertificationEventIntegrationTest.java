package tn.esprit.rescueops.training;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.rabbit.core.RabbitAdmin;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.amqp.rabbit.connection.CachingConnectionFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.mysql.MySQLContainer;
import org.testcontainers.rabbitmq.RabbitMQContainer;
import tn.esprit.rescueops.common.event.RescueOpsAmqpAutoConfiguration;
import tn.esprit.rescueops.training.dto.CertificationCreateRequest;
import tn.esprit.rescueops.training.dto.EvaluationAnswerRequest;
import tn.esprit.rescueops.training.dto.EvaluationCreateRequest;
import tn.esprit.rescueops.training.dto.EvaluationOptionRequest;
import tn.esprit.rescueops.training.dto.EvaluationQuestionRequest;
import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.dto.SessionFormationRequest;
import tn.esprit.rescueops.training.service.CertificationEventPublisher;
import tn.esprit.rescueops.training.service.CertificationExpirationOutboxService;
import tn.esprit.rescueops.training.service.CertificationService;
import tn.esprit.rescueops.training.service.EvaluationService;
import tn.esprit.rescueops.training.service.FormationService;
import tn.esprit.rescueops.training.service.SessionFormationService;
import tn.esprit.rescueops.training.service.UserDisplayNameResolver;

import java.nio.charset.StandardCharsets;
import java.sql.Date;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@Testcontainers
@org.springframework.boot.test.context.SpringBootTest(properties = {
        "eureka.client.enabled=false",
        "spring.cloud.discovery.enabled=false",
        "rescueops.training.events.enabled=false"})
class CertificationEventIntegrationTest {

    @Container
    @ServiceConnection
    static final MySQLContainer mysql = new MySQLContainer("mysql:8.4.13")
            .withTmpFs(Map.of("/var/lib/mysql", "rw"))
            .withStartupTimeoutSeconds(240)
            .withConnectTimeoutSeconds(240);

    @Container
    @ServiceConnection
    static final RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:4.3.8-management");

    @Autowired FormationService formations;
    @Autowired SessionFormationService sessions;
    @Autowired EvaluationService evaluations;
    @Autowired CertificationService certifications;
    @Autowired CertificationExpirationOutboxService expirations;
    @Autowired CertificationEventPublisher publisher;
    @Autowired RabbitAdmin rabbitAdmin;
    @Autowired RabbitTemplate rabbitTemplate;
    @Autowired CachingConnectionFactory rabbitConnectionFactory;
    @Autowired JdbcTemplate jdbc;
    @Autowired Clock clock;
    @MockitoBean UserDisplayNameResolver displayNames;

    private final String queueName = "ms-training-certification-test-" + UUID.randomUUID();

    @BeforeEach
    void declarerFileDeTest() {
        TopicExchange exchange = new TopicExchange(RescueOpsAmqpAutoConfiguration.EVENTS_EXCHANGE, true, false);
        // Keep the queue alive after receiveAsJson() so the expiration event can be
        // checked on the same queue; @AfterEach removes it from the disposable broker.
        Queue queue = new Queue(queueName, true, false, false);
        rabbitAdmin.declareExchange(exchange);
        rabbitAdmin.declareQueue(queue);
        Binding binding = BindingBuilder.bind(queue).to(exchange).with(CertificationEventPublisher.ROUTING_KEY);
        rabbitAdmin.declareBinding(binding);
    }

    @AfterEach
    void nettoyer() {
        SecurityContextHolder.clearContext();
        rabbitAdmin.deleteQueue(queueName);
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
    void publieLaDelivranceEtUneSeuleExpirationConfirmeeParRabbitMq() {
        authentifierAvecRole("formateur-1", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Formation événement", "Prérequis descriptif", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 2)).id();
        formations.publier(formationId);
        UUID learnerId = UUID.randomUUID();
        authentifierAvecRole(learnerId.toString(), "APPRENANT");
        sessions.inscrire(sessionId);
        authentifierAvecRole("formateur-1", "FORMATEUR");
        var evaluation = evaluations.creer(formationId, new EvaluationCreateRequest(50, List.of(
                new EvaluationQuestionRequest("Question", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false))))));
        authentifierAvecRole(learnerId.toString(), "APPRENANT");
        evaluations.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().get(0).id(),
                        evaluation.questions().get(0).options().get(0).id()))));
        authentifierAvecRole("formateur-1", "FORMATEUR");
        var certification = certifications.delivrer(new CertificationCreateRequest(evaluation.id(), learnerId,
                LocalDate.now(clock).plusDays(30)));

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM certification_event_outbox WHERE publie_le IS NULL",
                Integer.class)).isEqualTo(1);
        assertThat(publisher.publierEnAttente()).isEqualTo(1);
        String issuedJson = receiveAsJson();
        assertThat(issuedJson).contains("\"eventType\":\"certification.maj\"")
                .contains("\"certificationId\":\"" + certification.id() + "\"")
                .contains("\"titulaireUserId\":\"" + learnerId + "\"")
                .contains("\"action\":\"DELIVREE\"");
        assertThat(publisher.publierEnAttente()).isZero();

        jdbc.update("UPDATE certification SET valide_jusqu_au = ? WHERE id = UUID_TO_BIN(?)",
                Date.valueOf(LocalDate.now(clock).minusDays(1)), certification.id().toString());
        assertThat(expirations.programmerEvenementsExpiration()).isEqualTo(1);
        assertThat(publisher.publierEnAttente()).isEqualTo(1);
        String expiredJson = receiveAsJson();
        assertThat(expiredJson).contains("\"action\":\"EXPIREE\"")
                .contains("\"certificationId\":\"" + certification.id() + "\"");

        assertThat(expirations.programmerEvenementsExpiration()).isZero();
        assertThat(publisher.publierEnAttente()).isZero();
        assertThat(rabbitTemplate.receive(queueName, 300)).isNull();

        // Sans service abonné, l'événement est accepté par le broker et ne bloque pas les suivants.
        rabbitAdmin.deleteQueue(queueName);
        certifications.revoquer(certification.id(), "Dossier incomplet");
        assertThat(publisher.publierEnAttente()).isEqualTo(1);
        assertThat(publisher.publierEnAttente()).isZero();
    }

    @Test
    void conserveEtRejoueOutboxApresIndisponibiliteIsoleeDuBroker() {
        authentifierAvecRole("formateur-outage", "FORMATEUR");
        UUID formationId = formations.creer(new FormationRequest("Formation reprise broker",
                "Prérequis descriptif", null, null)).id();
        UUID sessionId = sessions.creer(formationId,
                new SessionFormationRequest(Instant.parse("2099-01-01T10:00:00Z"), 1)).id();
        formations.publier(formationId);
        UUID learnerId = UUID.randomUUID();
        authentifierAvecRole(learnerId.toString(), "APPRENANT");
        sessions.inscrire(sessionId);
        authentifierAvecRole("formateur-outage", "FORMATEUR");
        var evaluation = evaluations.creer(formationId, new EvaluationCreateRequest(100, List.of(
                new EvaluationQuestionRequest("Question", List.of(
                        new EvaluationOptionRequest("Correcte", true),
                        new EvaluationOptionRequest("Incorrecte", false))))));
        authentifierAvecRole(learnerId.toString(), "APPRENANT");
        evaluations.passer(evaluation.id(), new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.questions().get(0).id(),
                        evaluation.questions().get(0).options().get(0).id()))));
        authentifierAvecRole("formateur-outage", "FORMATEUR");
        var certification = certifications.delivrer(new CertificationCreateRequest(evaluation.id(), learnerId,
                LocalDate.now(clock).plusDays(30)));
        String eventId = jdbc.queryForObject("""
                SELECT BIN_TO_UUID(id) FROM certification_event_outbox
                WHERE certification_id = UUID_TO_BIN(?) AND action = 'DELIVREE'
                """, String.class, certification.id().toString());

        try {
            rabbitConnectionFactory.setAddresses((String) null);
            rabbitConnectionFactory.setAddresses("127.0.0.1:1");
            rabbitConnectionFactory.resetConnection();
            org.assertj.core.api.Assertions.assertThatThrownBy(publisher::publierEnAttente)
                    .isInstanceOf(AmqpException.class);
            assertThat(jdbc.queryForObject("""
                    SELECT COUNT(*) FROM certification_event_outbox
                    WHERE certification_id = UUID_TO_BIN(?) AND action = 'DELIVREE' AND publie_le IS NULL
                    """, Integer.class, certification.id().toString())).isEqualTo(1);
        } finally {
            rabbitConnectionFactory.setAddresses((String) null);
            rabbitConnectionFactory.setHost(rabbit.getHost());
            rabbitConnectionFactory.setPort(rabbit.getAmqpPort());
            rabbitConnectionFactory.resetConnection();
        }

        assertThat(publisher.publierEnAttente()).isEqualTo(1);
        String eventJson = receiveAsJson();
        assertThat(eventJson).contains("\"eventId\":\"" + eventId + "\"")
                .contains("\"certificationId\":\"" + certification.id() + "\"")
                .contains("\"action\":\"DELIVREE\"");
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM certification_event_outbox
                WHERE certification_id = UUID_TO_BIN(?) AND action = 'DELIVREE' AND publie_le IS NOT NULL
                """, Integer.class, certification.id().toString())).isEqualTo(1);
        assertThat(publisher.publierEnAttente()).isZero();
        assertThat(rabbitTemplate.receive(queueName, 300)).isNull();
    }

    private String receiveAsJson() {
        Message message = rabbitTemplate.receive(queueName, 5000);
        assertThat(message).isNotNull();
        return new String(message.getBody(), StandardCharsets.UTF_8);
    }

    private static void authentifierAvecRole(String subject, String role) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("integration-token").header("alg", "none").subject(subject)
                .claim("realm_access", java.util.Map.of("roles", List.of(role)))
                .issuedAt(now).expiresAt(now.plusSeconds(60)).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt,
                List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role))));
    }
}
