package tn.esprit.rescueops.resource;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.*;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.mysql.MySQLContainer;
import org.testcontainers.rabbitmq.RabbitMQContainer;
import tn.esprit.rescueops.common.error.ApiException;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.*;
import tn.esprit.rescueops.resource.service.*;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

/** Preuves sur un VRAI MySQL et un VRAI RabbitMQ (mêmes versions que le socle). Nécessite Docker. */
@Testcontainers
@SpringBootTest(properties = {"eureka.client.enabled=false", "spring.cloud.discovery.enabled=false"})
class ResourceIntegrationTest {

    @Container
    @ServiceConnection
    static MySQLContainer mysql = new MySQLContainer("mysql:8.4.13");

    @Container
    @ServiceConnection
    static RabbitMQContainer rabbit = new RabbitMQContainer("rabbitmq:4.3.8-management");

    @Autowired AmbulanceService ambulances;
    @Autowired EquipeService equipes;
    @Autowired EquipementService equipements;
    @Autowired MaintenanceService maintenances;
    @Autowired DisponibiliteService disponibilites;
    @Autowired ReservationService reservations;
    @Autowired RabbitTemplate rabbitTemplate;
    @Autowired AmqpAdmin amqpAdmin;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach
    void connecterLeGestionnaire() {
        Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject("gest-1").build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }

    @AfterEach
    void deconnecter() {
        SecurityContextHolder.clearContext();
    }

    private static String unique(String prefixe) {
        return prefixe + "-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private UUID equipeDeGarde() {
        UUID id = equipes.creer(new EquipeRequest(unique("EQ"), null, Set.of(Competence.PREMIERS_SECOURS),
                List.of(new EquipeRequest.Membre("Membre Un", FonctionMembre.AMBULANCIER)))).id();
        equipes.ajouterCreneau(id, new CreneauRequest(Instant.now().minusSeconds(3600), Instant.now().plusSeconds(3600)));
        return id;
    }

    private UUID ambulance() {
        return ambulances.creer(new AmbulanceRequest(unique("AMB"), null, null, "Base Lac", 36.8, 10.18)).id();
    }

    private UUID ambulancePrete() {
        UUID id = ambulance();
        ambulances.affecterEquipe(id, equipeDeGarde());
        equipements.creer(new EquipementRequest("DAE", unique("SN"), TypeEquipement.DEFIBRILLATEUR, EtatEquipement.FONCTIONNEL, id));
        return id;
    }

    private Disponibilite statut(UUID id) {
        return ambulances.trouver(id).statut();
    }

    private static String code(Callable<?> action) {
        try {
            action.call();
            return "OK";
        } catch (ApiException e) {
            return e.code();
        } catch (Exception e) {
            return e.getClass().getSimpleName() + " : " + e.getMessage();
        }
    }

    /** Lance toutes les actions au même instant et renvoie leurs résultats. */
    private static List<String> simultanement(List<Callable<String>> actions) throws Exception {
        try (ExecutorService pool = Executors.newFixedThreadPool(actions.size())) {
            CountDownLatch depart = new CountDownLatch(1);
            List<Future<String>> futurs = actions.stream().map(a -> pool.submit(() -> {
                depart.await();
                return a.call();
            })).toList();
            depart.countDown();
            List<String> resultats = new ArrayList<>();
            for (Future<String> f : futurs) {
                resultats.add(f.get(60, TimeUnit.SECONDS));
            }
            return resultats;
        }
    }

    private int reservationsActives(UUID ambulanceId) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM reservation WHERE ambulance_id = UUID_TO_BIN(?) AND statut = 'ACTIVE'",
                Integer.class, ambulanceId.toString());
    }

    /** BNF-05 : 50 opérateurs veulent la même ambulance, un seul l'obtient. */
    @Test
    void cinquanteReservationsSimultaneesUneSeuleReussit() throws Exception {
        UUID id = ambulancePrete();
        List<Callable<String>> actions = new ArrayList<>();
        for (int i = 0; i < 50; i++) {
            String operateur = "op-" + i;
            actions.add(() -> code(() -> reservations.reserver(id, null, operateur)));
        }
        List<String> codes = simultanement(actions);

        assertThat(codes).filteredOn("OK"::equals).hasSize(1);
        assertThat(codes).filteredOn("AMBULANCE_INDISPONIBLE"::equals).hasSize(49);
        assertThat(reservationsActives(id)).isEqualTo(1);
        assertThat(statut(id)).isEqualTo(Disponibilite.RESERVEE);
    }

    /** Même si le code était contourné, la base refuse une 2e réservation active. */
    @Test
    void laBaseRefuseUneDeuxiemeReservationActive() {
        UUID id = ambulancePrete();
        reservations.reserver(id, null, "op");
        assertThatThrownBy(() -> jdbc.update("""
                INSERT INTO reservation (id, ambulance_id, statut, reservee_par, reservee_le)
                VALUES (UUID_TO_BIN(UUID()), UUID_TO_BIN(?), 'ACTIVE', 'x', NOW(6))""", id.toString()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    /** Réservation et mise en maintenance au même instant : une seule des deux passe. */
    @Test
    void reservationContreMaintenance() throws Exception {
        for (int i = 0; i < 5; i++) {
            UUID id = ambulancePrete();
            UUID m = maintenances.planifier(new MaintenanceRequest(id, TypeMaintenance.PREVENTIVE, null,
                    Instant.now().plus(Duration.ofDays(5))), "g").id();
            List<String> codes = simultanement(List.of(
                    () -> code(() -> reservations.reserver(id, null, "op")),
                    () -> code(() -> maintenances.demarrer(m))));
            assertThat(codes).filteredOn("OK"::equals).hasSize(1);
            assertThat(reservationsActives(id)).isEqualTo(statut(id) == Disponibilite.RESERVEE ? 1 : 0);
        }
    }

    /** Une même équipe demandée par deux ambulances au même instant. */
    @Test
    void uneEquipeNEstJamaisAffecteeDeuxFois() throws Exception {
        UUID a = ambulance(), b = ambulance(), equipe = equipeDeGarde();
        List<String> codes = simultanement(List.of(
                () -> code(() -> ambulances.affecterEquipe(a, equipe)),
                () -> code(() -> ambulances.affecterEquipe(b, equipe))));
        assertThat(codes).containsExactlyInAnyOrder("OK", "EQUIPE_DEJA_AFFECTEE");
    }

    @Test
    void cycleCompletReserverPartirLiberer() {
        UUID id = ambulancePrete();
        UUID equipe = ambulances.trouver(id).equipeId();
        assertThat(disponibilites.disponibles("AMBULANCE")).extracting(RessourceDisponible::id).contains(id);

        reservations.reserver(id, new ReserverRequest(null, "INC-1"), "op");
        assertThat(disponibilites.disponibles(null)).extracting(RessourceDisponible::id).doesNotContain(id);
        assertThat(equipes.trouver(equipe).statut()).isEqualTo(StatutEquipe.ENGAGEE);
        assertThat(code(() -> ambulances.affecterEquipe(id, null))).isEqualTo("AMBULANCE_ENGAGEE");
        assertThat(code(() -> equipes.changerStatut(equipe, StatutEquipe.EN_REPOS))).isEqualTo("EQUIPE_ENGAGEE");

        reservations.partir(id);
        assertThat(statut(id)).isEqualTo(Disponibilite.EN_MISSION);
        reservations.liberer(id, "op2");
        assertThat(statut(id)).isEqualTo(Disponibilite.DISPONIBLE);
        assertThat(equipes.trouver(equipe).statut()).isEqualTo(StatutEquipe.DISPONIBLE);
        assertThat(code(() -> reservations.liberer(id, "op2"))).isEqualTo("AUCUNE_RESERVATION");
        assertThat(reservations.historique(id, null)).singleElement().satisfies(r -> {
            assertThat(r.reserveePar()).isEqualTo("op");
            assertThat(r.libereePar()).isEqualTo("op2");
            assertThat(r.incidentId()).isEqualTo("INC-1");
        });
    }

    @Test
    void uneAmbulanceIncompleteNePartPas() {
        UUID id = ambulance();
        assertThat(code(() -> reservations.reserver(id, null, "op"))).isEqualTo("AMBULANCE_INCOMPATIBLE");
        assertThat(statut(id)).isEqualTo(Disponibilite.DISPONIBLE);
    }

    @Test
    void lesDisponibilitesSuiventLePlanning() {
        UUID id = ambulancePrete();
        Instant demain = Instant.now().plus(Duration.ofDays(1));
        assertThat(ligne(id, null).disponible()).isTrue();
        assertThat(ligne(id, demain).motifs()).extracting(MotifIndisponibilite::code)
                .containsExactly(MotifIndisponibilite.Code.HORS_PLANNING);

        equipes.ajouterCreneau(ambulances.trouver(id).equipeId(),
                new CreneauRequest(demain.minusSeconds(3600), demain.plusSeconds(3600)));
        assertThat(ligne(id, demain).disponible()).isTrue();
    }

    private DisponibiliteResponse ligne(UUID id, Instant date) {
        return disponibilites.consulter(date).stream().filter(d -> d.ambulance().id().equals(id)).findFirst().orElseThrow();
    }

    @Test
    void reglesDuPlanning() {
        UUID id = equipeDeGarde();
        Instant t = Instant.now().plus(Duration.ofDays(2));
        equipes.ajouterCreneau(id, new CreneauRequest(t, t.plusSeconds(3600)));
        assertThat(code(() -> equipes.ajouterCreneau(id, new CreneauRequest(t.plusSeconds(1800), t.plusSeconds(7200))))).isEqualTo("CRENEAU_CHEVAUCHANT");
        assertThat(code(() -> equipes.ajouterCreneau(id, new CreneauRequest(t.plusSeconds(3600), t.plusSeconds(7200))))).isEqualTo("OK");
        assertThat(code(() -> equipes.ajouterCreneau(id, new CreneauRequest(t, t)))).isEqualTo("CRENEAU_INVALIDE");
        assertThat(code(() -> equipes.ajouterCreneau(id, new CreneauRequest(t.plusSeconds(90000), t.plusSeconds(190000))))).isEqualTo("CRENEAU_INVALIDE");
    }

    @Test
    void modificationDUneEquipeEtDoublons() {
        String nom = unique("Bravo");
        UUID id = equipes.creer(new EquipeRequest(nom, null, Set.of(Competence.PEDIATRIE), null)).id();
        EquipeResponse r = equipes.modifier(id, new EquipeRequest(nom, null, Set.of(Competence.REANIMATION),
                List.of(new EquipeRequest.Membre("A", FonctionMembre.MEDECIN), new EquipeRequest.Membre("B", FonctionMembre.INFIRMIER))));
        assertThat(r.competences()).containsExactly(Competence.REANIMATION);
        assertThat(equipes.trouver(id).membres()).extracting(MembreEquipe::nom).containsExactly("A", "B");
        assertThat(code(() -> equipes.creer(new EquipeRequest(nom, null, null, null)))).isEqualTo("EQUIPE_EXISTANTE");
        String immat = ambulances.trouver(ambulance()).immatriculation();
        assertThat(code(() -> ambulances.creer(new AmbulanceRequest(immat, null, null, null, null, null)))).isEqualTo("IMMATRICULATION_EXISTANTE");
    }

    @Test
    void cycleDeMaintenanceEtRetraitDuParc() {
        UUID id = ambulancePrete();
        UUID m = maintenances.planifier(new MaintenanceRequest(id, TypeMaintenance.CORRECTIVE, "freins", Instant.now()), "g").id();
        assertThat(code(() -> reservations.reserver(id, null, "op"))).isEqualTo("AMBULANCE_INCOMPATIBLE");
        maintenances.demarrer(m);
        assertThat(statut(id)).isEqualTo(Disponibilite.EN_MAINTENANCE);
        assertThat(code(() -> { ambulances.retirer(id); return null; })).isEqualTo("AMBULANCE_OCCUPEE");
        maintenances.terminer(m);
        assertThat(code(() -> maintenances.annuler(m))).isEqualTo("TRANSITION_INVALIDE");
        UUID equipe = ambulances.trouver(id).equipeId();

        ambulances.retirer(id);
        assertThat(code(() -> ambulances.trouver(id))).isEqualTo("RESSOURCE_INTROUVABLE");
        assertThat(equipes.trouver(equipe).ambulanceId()).isNull();
    }

    @Test
    void leMaterielDUneAmbulanceEngageeNePeutPasPartir() {
        UUID id = ambulancePrete();
        EquipementResponse dae = equipements.lister().stream().filter(e -> id.equals(e.ambulanceId())).findFirst().orElseThrow();
        reservations.reserver(id, null, "op");
        assertThat(code(() -> equipements.modifier(dae.id(), new EquipementRequest(dae.nom(), dae.numeroSerie(), dae.type(), dae.etat(), null))))
                .isEqualTo("AMBULANCE_ENGAGEE");
        assertThat(code(() -> equipements.modifier(dae.id(), new EquipementRequest(dae.nom(), dae.numeroSerie(), dae.type(), EtatEquipement.EN_PANNE, id))))
                .isEqualTo("OK");
    }

    private void missionTerminee(UUID eventId, Instant date, Map<String, Object> payload) {
        rabbitTemplate.convertAndSend("rescueops.events", "mission.terminee",
                new RescueOpsEvent<>(eventId, "mission.terminee", 1, date, null, payload));
    }

    private void attendreTraitement(UUID eventId) {
        await().atMost(Duration.ofSeconds(15)).until(() -> jdbc.queryForObject(
                "SELECT COUNT(*) FROM evenement_traite WHERE event_id = UUID_TO_BIN(?)", Integer.class, eventId.toString()) == 1);
    }

    /** BNF-08 : le même mission.terminee rejoué ne libère pas l'ambulance repartie entre-temps. */
    @Test
    void missionTermineeLibereUneSeuleFois() {
        UUID id = ambulancePrete(), mission = UUID.randomUUID(), evt = UUID.randomUUID();
        reservations.reserver(id, new ReserverRequest(mission, null), "op");
        missionTerminee(evt, Instant.now(), Map.of("missionId", mission.toString()));
        await().atMost(Duration.ofSeconds(15)).until(() -> statut(id) == Disponibilite.DISPONIBLE);

        reservations.reserver(id, null, "op");
        missionTerminee(evt, Instant.now(), Map.of("missionId", mission.toString(), "ambulanceId", id.toString()));
        UUID temoin = UUID.randomUUID();   // traité après le doublon : la file est unique et ordonnée
        missionTerminee(temoin, Instant.now(), Map.of());
        attendreTraitement(temoin);
        assertThat(statut(id)).isEqualTo(Disponibilite.RESERVEE);
    }

    /** Un message en retard (autre mission, ou antérieur à la réservation) est sans effet. */
    @Test
    void unMessagePerimeNeLiberePasLAmbulance() {
        UUID id = ambulancePrete(), autre = UUID.randomUUID(), ancien = UUID.randomUUID(), bon = UUID.randomUUID();
        reservations.reserver(id, new ReserverRequest(UUID.randomUUID(), null), "op");
        missionTerminee(autre, Instant.now(), Map.of("missionId", UUID.randomUUID().toString(), "ambulanceId", id.toString()));
        attendreTraitement(autre);
        assertThat(statut(id)).isEqualTo(Disponibilite.RESERVEE);

        reservations.liberer(id, "op");
        reservations.reserver(id, null, "op");
        missionTerminee(ancien, Instant.now().minusSeconds(600), Map.of("ambulanceId", id.toString()));
        attendreTraitement(ancien);
        assertThat(statut(id)).isEqualTo(Disponibilite.RESERVEE);

        missionTerminee(bon, Instant.now(), Map.of("ambulanceId", id.toString()));
        attendreTraitement(bon);
        assertThat(statut(id)).isEqualTo(Disponibilite.DISPONIBLE);
    }

    @Test
    void evenementsPubliesApresCommit() {
        Queue espion = new Queue("test.espion." + UUID.randomUUID(), true, false, false);
        amqpAdmin.declareQueue(espion);
        amqpAdmin.declareBinding(BindingBuilder.bind(espion).to(new TopicExchange("rescueops.events")).with("ressource.#"));
        UUID id = ambulancePrete();
        reservations.reserver(id, null, "op");
        reservations.liberer(id, "op");

        List<String> recus = new ArrayList<>();
        await().atMost(Duration.ofSeconds(15)).until(() -> {
            Message m = rabbitTemplate.receive(espion.getName(), 500);
            if (m != null && new String(m.getBody()).contains(id.toString())) {
                recus.add(m.getMessageProperties().getReceivedRoutingKey());
            }
            return recus.size() == 2;
        });
        amqpAdmin.deleteQueue(espion.getName());
        assertThat(recus).containsExactly("ressource.reservee", "ressource.liberee");
    }
}
