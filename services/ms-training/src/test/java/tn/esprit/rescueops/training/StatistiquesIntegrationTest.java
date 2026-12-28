package tn.esprit.rescueops.training;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.mysql.MySQLContainer;
import tn.esprit.rescueops.training.dto.StatistiquesResponse;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.Granularite;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.PointSerie;
import tn.esprit.rescueops.training.service.StatistiquesService;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Tableau de bord statistique validé sur un vrai MySQL 8.4 : requêtes natives, bornes UTC, périmètre des
 * propriétaires, absence de multiplication des agrégats et nombre de requêtes constant.
 */
@Testcontainers
@AutoConfigureMockMvc
@org.springframework.boot.test.context.SpringBootTest(properties = {
        "eureka.client.enabled=false",
        "spring.cloud.discovery.enabled=false",
        "spring.rabbitmq.listener.simple.auto-startup=false",
        "rescueops.training.events.enabled=false"})
class StatistiquesIntegrationTest {

    @Container
    @ServiceConnection
    static final MySQLContainer mysql = new MySQLContainer("mysql:8.4.13")
            .withTmpFs(Map.of("/var/lib/mysql", "rw"))
            .withStartupTimeoutSeconds(240)
            .withConnectTimeoutSeconds(240);

    private static final String URL = "/api/trainings/statistiques";
    private static final String MARS = "du=2026-03-01&au=2026-03-31";

    private static final String SUB_A = "aaaaaaaa-0000-4000-8000-00000000000a";
    private static final String SUB_B = "bbbbbbbb-0000-4000-8000-00000000000b";
    private static final String SUB_SANS_FORMATION = "cccccccc-0000-4000-8000-00000000000c";
    private static final String L1 = "11111111-0000-4000-8000-000000000001";
    private static final String L2 = "22222222-0000-4000-8000-000000000002";
    private static final String L3 = "33333333-0000-4000-8000-000000000003";
    private static final String L9 = "99999999-0000-4000-8000-000000000009";

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired StatistiquesService service;

    private final LocalDate aujourdhui = LocalDate.now(ZoneOffset.UTC);
    private UUID a1;
    private UUID a2;
    private UUID a3;
    private UUID b1;
    private UUID aMajuscules;

    /**
     * Jeu de données de mars 2026 (voir les commentaires pour les bornes). Toute l'activité de SUB_A porte sur A1.
     */
    @BeforeEach
    void alimenter() {
        a1 = formation("A1", "PUBLIEE", SUB_A, "2026-03-05T10:00:00Z");
        a2 = formation("A2 sans activité", "BROUILLON", SUB_A, "2026-02-10T08:00:00Z");
        a3 = formation("A3", "ARCHIVEE", SUB_A, "2026-03-31T23:59:59.999999Z");      // dernière microseconde incluse
        b1 = formation("B1", "PUBLIEE", SUB_B, "2026-03-01T00:00:00Z");              // borne basse incluse
        // Même sub à la casse près : ne doit jamais être attribué à SUB_A.
        aMajuscules = formation("A majuscules", "PUBLIEE", SUB_A.toUpperCase(), "2026-03-10T12:00:00Z");

        // Sessions de A1 : 2 dans la période (dont une sans inscrit), 2 hors période.
        UUID s1 = session(a1, "2026-03-10T09:00:00Z", 10);
        session(a1, "2026-03-20T09:00:00Z", 5);
        UUID sAvril = session(a1, "2026-04-01T00:00:00Z", 50);                       // borne haute exclue
        UUID sFevrier = session(a1, "2026-02-28T23:59:59.999999Z", 7);
        inscription(s1, L1, "2026-03-02T08:00:00Z");
        inscription(s1, L2, "2026-03-03T08:00:00Z");
        inscription(s1, L3, "2026-02-27T08:00:00Z");     // retenue pour le remplissage, hors flux de mars
        inscription(sAvril, L1, "2026-03-04T08:00:00Z"); // 2e inscription de L1 dans la période
        inscription(sFevrier, L2, "2026-02-01T08:00:00Z");
        // Session de B1, avec un apprenant commun à A1.
        UUID sb = session(b1, "2026-03-15T09:00:00Z", 100);
        inscription(sb, L9, "2026-03-15T08:00:00Z");
        inscription(sb, L1, "2026-03-16T08:00:00Z");

        // QCM
        UUID ea = evaluation(a1, SUB_A);
        tentative(ea, L1, "60.00", false, "2026-03-05T10:00:00Z");
        tentative(ea, L1, "80.00", true, "2026-03-06T10:00:00Z");
        tentative(ea, L2, "75.50", true, "2026-03-31T23:59:59Z");
        tentative(ea, L2, "100.00", true, "2026-04-01T00:00:00Z");                  // hors période
        UUID eb = evaluation(b1, SUB_B);
        tentative(eb, L9, "10.00", false, "2026-03-15T10:00:00Z");

        // Certifications : expiration inclusive à la date UTC du calcul ; un renouvellement est une délivrance.
        certification(ea, L1, "2026-03-06T12:00:00Z", aujourdhui);
        certification(ea, L2, "2026-01-10T12:00:00Z", aujourdhui.minusDays(1));
        certification(ea, L2, "2026-03-31T10:00:00Z", aujourdhui.plusDays(365));
        certification(eb, L9, "2026-03-15T12:00:00Z", aujourdhui.minusDays(1));

        // Simulations : la révision 1 est archivée mais reste comptée.
        UUID cle = UUID.randomUUID();
        UUID rev1 = scenario(a1, cle, 1, "ARCHIVEE");
        UUID rev2 = scenario(a1, cle, 2, "PUBLIEE");
        execution(rev1, L1, "TERMINEE", "50.00", "2026-03-02T10:00:00Z", "2026-03-02T10:30:00Z");
        execution(rev2, L1, "EN_COURS", null, "2026-03-25T10:00:00Z", null);
        execution(rev2, L2, "TERMINEE", "90.00", "2026-02-27T10:00:00Z", "2026-03-01T00:00:00Z");
        execution(rev2, L3, "TERMINEE", "10.00", "2026-03-31T23:00:00Z", "2026-04-01T00:30:00Z");
        UUID revB = scenario(b1, UUID.randomUUID(), 1, "PUBLIEE");
        execution(revB, L9, "TERMINEE", "30.00", "2026-03-15T10:00:00Z", "2026-03-15T10:20:00Z");
    }

    @AfterEach
    void nettoyer() {
        SecurityContextHolder.clearContext();
        for (String table : List.of("simulation_reponse", "simulation_execution", "simulation_action",
                "simulation_situation", "simulation_scenario", "certification_event_outbox", "certification",
                "evaluation_attempt_answer", "evaluation_attempt", "evaluation_option", "evaluation_question",
                "evaluation", "inscription_session", "session_formation", "formation")) {
            jdbc.update("DELETE FROM " + table);
        }
    }

    // ------------------------------------------------------------------ sécurité

    @Test
    void sansJetonLaReponseEst401() throws Exception {
        mvc.perform(get(URL)).andExpect(status().isUnauthorized());
    }

    @Test
    void unRoleNonAutoriseRecoit403() throws Exception {
        for (String role : List.of("APPRENANT", "GESTIONNAIRE_RESSOURCES", "CITOYEN")) {
            mvc.perform(get(URL).with(jeton(L1, role)))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.code").value("ACCES_REFUSE"));
        }
    }

    @Test
    void leFormateurNeVoitQueSesFormationsAvecSubExact() throws Exception {
        mvc.perform(get(URL + "?" + MARS).with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.perimetre.portee").value("FORMATIONS_DU_FORMATEUR"))
                .andExpect(jsonPath("$.perimetre.formationId").value(nullValue()))
                .andExpect(jsonPath("$.indicateurs.formations.total").value(3))
                .andExpect(jsonPath("$.indicateurs.formations.brouillons").value(1))
                .andExpect(jsonPath("$.indicateurs.formations.publiees").value(1))
                .andExpect(jsonPath("$.indicateurs.formations.archivees").value(1))
                .andExpect(jsonPath("$.indicateurs.formations.creeesSurPeriode").value(2))
                // Capacités 10 + 5 comptées une fois, malgré 3 inscrits sur la première session.
                .andExpect(jsonPath("$.indicateurs.sessions.sessions").value(2))
                .andExpect(jsonPath("$.indicateurs.sessions.sessionsSansInscrit").value(1))
                .andExpect(jsonPath("$.indicateurs.sessions.placesOffertes").value(15))
                .andExpect(jsonPath("$.indicateurs.sessions.inscriptionsRetenues").value(3))
                .andExpect(jsonPath("$.indicateurs.sessions.tauxRemplissage").value(20.0))
                // 3 inscriptions de mars, dont 2 de L1 : 2 apprenants distincts.
                .andExpect(jsonPath("$.indicateurs.inscriptions.inscriptions").value(3))
                .andExpect(jsonPath("$.indicateurs.inscriptions.apprenantsDistincts").value(2))
                .andExpect(jsonPath("$.indicateurs.qcm.tentatives").value(3))
                .andExpect(jsonPath("$.indicateurs.qcm.reussies").value(2))
                .andExpect(jsonPath("$.indicateurs.qcm.tauxReussite").value(66.67))
                .andExpect(jsonPath("$.indicateurs.qcm.scoreMoyen").value(71.83))
                .andExpect(jsonPath("$.indicateurs.certifications.delivreesSurPeriode").value(2))
                .andExpect(jsonPath("$.indicateurs.certifications.validesALaDateDuCalcul").value(2))
                .andExpect(jsonPath("$.indicateurs.simulations.demarrees").value(3))
                .andExpect(jsonPath("$.indicateurs.simulations.terminees").value(2))
                .andExpect(jsonPath("$.indicateurs.simulations.scoreMoyenTerminees").value(70.0))
                .andExpect(jsonPath("$.formations.totalElements").value(3))
                .andExpect(jsonPath("$.formations.content[*].titre", not(org.hamcrest.Matchers.hasItem("B1"))))
                .andExpect(jsonPath("$.formations.content[*].titre",
                        not(org.hamcrest.Matchers.hasItem("A majuscules"))));
    }

    @Test
    void deuxProprietairesSontIsoles() throws Exception {
        mvc.perform(get(URL + "?" + MARS).with(jeton(SUB_B, "FORMATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.indicateurs.formations.total").value(1))
                .andExpect(jsonPath("$.indicateurs.formations.creeesSurPeriode").value(1))
                .andExpect(jsonPath("$.indicateurs.sessions.sessions").value(1))
                .andExpect(jsonPath("$.indicateurs.sessions.placesOffertes").value(100))
                .andExpect(jsonPath("$.indicateurs.sessions.inscriptionsRetenues").value(2))
                .andExpect(jsonPath("$.indicateurs.sessions.tauxRemplissage").value(2.0))
                .andExpect(jsonPath("$.indicateurs.inscriptions.inscriptions").value(2))
                .andExpect(jsonPath("$.indicateurs.inscriptions.apprenantsDistincts").value(2))
                .andExpect(jsonPath("$.indicateurs.qcm.tentatives").value(1))
                .andExpect(jsonPath("$.indicateurs.qcm.reussies").value(0))
                .andExpect(jsonPath("$.indicateurs.qcm.tauxReussite").value(0.0))
                .andExpect(jsonPath("$.indicateurs.qcm.scoreMoyen").value(10.0))
                .andExpect(jsonPath("$.indicateurs.certifications.delivreesSurPeriode").value(1))
                .andExpect(jsonPath("$.indicateurs.certifications.validesALaDateDuCalcul").value(0))
                .andExpect(jsonPath("$.indicateurs.simulations.demarrees").value(1))
                .andExpect(jsonPath("$.indicateurs.simulations.terminees").value(1))
                .andExpect(jsonPath("$.indicateurs.simulations.scoreMoyenTerminees").value(30.0))
                .andExpect(jsonPath("$.formations.content", hasSize(1)))
                .andExpect(jsonPath("$.formations.content[0].formationId").value(b1.toString()));
    }

    @Test
    void lAdministrateurVoitToutesLesFormations() throws Exception {
        verifierTotauxAdministrateur(mvc.perform(get(URL + "?" + MARS).with(jeton(SUB_A, "ADMIN"))));
    }

    @Test
    void adminEstPrioritaireEnMultirole() throws Exception {
        verifierTotauxAdministrateur(mvc.perform(get(URL + "?" + MARS)
                .with(jeton(SUB_A, "FORMATEUR", "APPRENANT", "ADMIN"))));
    }

    private void verifierTotauxAdministrateur(org.springframework.test.web.servlet.ResultActions resultat)
            throws Exception {
        resultat.andExpect(status().isOk())
                .andExpect(jsonPath("$.perimetre.portee").value("TOUTES_FORMATIONS"))
                .andExpect(jsonPath("$.indicateurs.formations.total").value(5))
                .andExpect(jsonPath("$.indicateurs.formations.publiees").value(3))
                .andExpect(jsonPath("$.indicateurs.formations.creeesSurPeriode").value(4))
                .andExpect(jsonPath("$.indicateurs.sessions.sessions").value(3))
                .andExpect(jsonPath("$.indicateurs.sessions.placesOffertes").value(115))
                .andExpect(jsonPath("$.indicateurs.sessions.inscriptionsRetenues").value(5))
                .andExpect(jsonPath("$.indicateurs.sessions.tauxRemplissage").value(4.35))
                .andExpect(jsonPath("$.indicateurs.inscriptions.inscriptions").value(5))
                .andExpect(jsonPath("$.indicateurs.inscriptions.apprenantsDistincts").value(3))
                .andExpect(jsonPath("$.indicateurs.qcm.tentatives").value(4))
                .andExpect(jsonPath("$.indicateurs.qcm.tauxReussite").value(50.0))
                .andExpect(jsonPath("$.indicateurs.qcm.scoreMoyen").value(56.38))
                .andExpect(jsonPath("$.indicateurs.certifications.delivreesSurPeriode").value(3))
                .andExpect(jsonPath("$.indicateurs.certifications.validesALaDateDuCalcul").value(2))
                .andExpect(jsonPath("$.indicateurs.simulations.demarrees").value(4))
                .andExpect(jsonPath("$.indicateurs.simulations.terminees").value(3))
                .andExpect(jsonPath("$.indicateurs.simulations.scoreMoyenTerminees").value(56.67))
                .andExpect(jsonPath("$.formations.totalElements").value(5));
    }

    @Test
    void uneFormationTierceOuInexistanteDonneLeMeme404() throws Exception {
        String tierce = mvc.perform(get(URL + "?formationId=" + b1).with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        String inexistante = mvc.perform(get(URL + "?formationId=" + UUID.randomUUID())
                        .with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        String casse = mvc.perform(get(URL + "?formationId=" + aMajuscules).with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();

        assertThat(sansChampsVariables(tierce)).isEqualTo(sansChampsVariables(inexistante))
                .isEqualTo(sansChampsVariables(casse));
        assertThat(tierce).contains("\"code\":\"RESSOURCE_INTROUVABLE\"").doesNotContain("B1");
    }

    @Test
    void leFiltreParFormationRestreintChaqueAgregat() throws Exception {
        mvc.perform(get(URL + "?" + MARS + "&formationId=" + a1).with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.perimetre.formationId").value(a1.toString()))
                .andExpect(jsonPath("$.indicateurs.formations.total").value(1))
                .andExpect(jsonPath("$.indicateurs.sessions.placesOffertes").value(15))
                .andExpect(jsonPath("$.indicateurs.inscriptions.inscriptions").value(3))
                .andExpect(jsonPath("$.indicateurs.qcm.tentatives").value(3))
                .andExpect(jsonPath("$.formations.content", hasSize(1)))
                .andExpect(jsonPath("$.formations.content[0].formationId").value(a1.toString()))
                .andExpect(jsonPath("$.formations.content[0].qcm.scoreMoyen").value(71.83));

        mvc.perform(get(URL + "?" + MARS + "&formationId=" + b1).with(jeton(SUB_A, "ADMIN")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.indicateurs.formations.total").value(1))
                .andExpect(jsonPath("$.indicateurs.sessions.placesOffertes").value(100))
                .andExpect(jsonPath("$.indicateurs.qcm.tentatives").value(1));
    }

    @Test
    void aucunIdentifiantDApprenantOuDeTitulaireNEstExpose() throws Exception {
        String json = mvc.perform(get(URL + "?" + MARS).with(jeton(SUB_A, "ADMIN")))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(json).doesNotContain(L1, L2, L3, L9, SUB_A, SUB_B);
    }

    // ------------------------------------------------------------------ validation

    @Test
    void lesParametresInvalidesDonnent400() throws Exception {
        Map<String, String> attendus = Map.of(
                "du=2026-03-31&au=2026-03-01", "PERIODE_INVALIDE",
                "du=2024-01-01&au=2025-01-01", "PERIODE_TROP_LONGUE",
                "du=31-03-2026", "REQUETE_ILLISIBLE",
                "formationId=pas-un-uuid", "REQUETE_ILLISIBLE");
        for (var cas : attendus.entrySet()) {
            mvc.perform(get(URL + "?" + cas.getKey()).with(jeton(SUB_A, "FORMATEUR")))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value(cas.getValue()));
        }
        for (String pagination : List.of("size=0", "size=101", "page=-1", "size=abc")) {
            mvc.perform(get(URL + "?" + pagination).with(jeton(SUB_A, "FORMATEUR")))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(get(URL + "?du=2024-01-01&au=2024-12-31&size=100").with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.periode.nombreJours").value(366))
                .andExpect(jsonPath("$.periode.granularite").value("SEMAINE"));
    }

    @Test
    void laPeriodeParDefautCouvreTrenteJoursUtc() throws Exception {
        mvc.perform(get(URL).with(jeton(SUB_A, "FORMATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.periode.du").value(aujourdhui.minusDays(29).toString()))
                .andExpect(jsonPath("$.periode.au").value(aujourdhui.toString()))
                .andExpect(jsonPath("$.periode.nombreJours").value(30))
                .andExpect(jsonPath("$.periode.granularite").value("JOUR"))
                .andExpect(jsonPath("$.periode.debutInclus").value(aujourdhui.minusDays(29) + "T00:00:00Z"))
                .andExpect(jsonPath("$.periode.finExclue").value(aujourdhui.plusDays(1) + "T00:00:00Z"))
                .andExpect(jsonPath("$.series", hasSize(30)))
                .andExpect(jsonPath("$.calculeLe").exists());
    }

    // ------------------------------------------------------------------ règles de calcul

    @Test
    void lesDenominateursNulsDonnentNullEtLesCompteursZero() throws Exception {
        mvc.perform(get(URL + "?" + MARS).with(jeton(SUB_SANS_FORMATION, "FORMATEUR")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.indicateurs.formations.total").value(0))
                .andExpect(jsonPath("$.indicateurs.sessions.sessions").value(0))
                .andExpect(jsonPath("$.indicateurs.sessions.placesOffertes").value(0))
                .andExpect(jsonPath("$.indicateurs.sessions.tauxRemplissage").value(nullValue()))
                .andExpect(jsonPath("$.indicateurs.inscriptions.apprenantsDistincts").value(0))
                .andExpect(jsonPath("$.indicateurs.qcm.tentatives").value(0))
                .andExpect(jsonPath("$.indicateurs.qcm.tauxReussite").value(nullValue()))
                .andExpect(jsonPath("$.indicateurs.qcm.scoreMoyen").value(nullValue()))
                .andExpect(jsonPath("$.indicateurs.certifications.validesALaDateDuCalcul").value(0))
                .andExpect(jsonPath("$.indicateurs.simulations.scoreMoyenTerminees").value(nullValue()))
                .andExpect(jsonPath("$.series", hasSize(31)))
                .andExpect(jsonPath("$.series[0].tauxRemplissage").value(nullValue()))
                .andExpect(jsonPath("$.formations.content", hasSize(0)))
                .andExpect(jsonPath("$.formations.totalElements").value(0))
                .andExpect(jsonPath("$.formations.totalPages").value(0))
                .andExpect(jsonPath("$.formations.first").value(true))
                .andExpect(jsonPath("$.formations.last").value(true));
    }

    @Test
    void leDetailParFormationReprendLesMemesReglesEtInclutLesFormationsSansActivite() {
        authentifier(SUB_A, "FORMATEUR");
        StatistiquesResponse reponse = service.calculer(LocalDate.parse("2026-03-01"),
                LocalDate.parse("2026-03-31"), null, 0, 20);

        assertThat(reponse.formations().content()).extracting(StatistiquesResponse.StatistiquesFormation::formationId)
                .containsExactly(a3, a1, a2);            // création décroissante
        var detailA1 = reponse.formations().content().get(1);
        assertThat(detailA1.sessions()).isEqualTo(reponse.indicateurs().sessions());
        assertThat(detailA1.inscriptions()).isEqualTo(reponse.indicateurs().inscriptions());
        assertThat(detailA1.qcm()).isEqualTo(reponse.indicateurs().qcm());
        assertThat(detailA1.certifications()).isEqualTo(reponse.indicateurs().certifications());
        assertThat(detailA1.simulations()).isEqualTo(reponse.indicateurs().simulations());
        var detailA2 = reponse.formations().content().get(2);
        assertThat(detailA2.sessions().tauxRemplissage()).isNull();
        assertThat(detailA2.qcm().tentatives()).isZero();
        assertThat(detailA2.qcm().scoreMoyen()).isNull();
        assertThat(detailA2.simulations().scoreMoyenTerminees()).isNull();
    }

    @Test
    void lesTotauxSontIndependantsDeLaPagination() {
        authentifier(SUB_A, "ADMIN");
        LocalDate du = LocalDate.parse("2026-03-01");
        LocalDate au = LocalDate.parse("2026-03-31");
        StatistiquesResponse page0 = service.calculer(du, au, null, 0, 2);
        StatistiquesResponse page2 = service.calculer(du, au, null, 2, 2);
        StatistiquesResponse complet = service.calculer(du, au, null, 0, 100);

        assertThat(page0.indicateurs()).isEqualTo(complet.indicateurs()).isEqualTo(page2.indicateurs());
        assertThat(page0.series()).isEqualTo(complet.series()).isEqualTo(page2.series());
        assertThat(page0.formations().content()).hasSize(2);
        assertThat(page0.formations().totalElements()).isEqualTo(5);
        assertThat(page0.formations().totalPages()).isEqualTo(3);
        assertThat(page0.formations().first()).isTrue();
        assertThat(page0.formations().last()).isFalse();
        assertThat(page2.formations().content()).extracting(StatistiquesResponse.StatistiquesFormation::formationId)
                .containsExactly(a2);
        assertThat(page2.formations().last()).isTrue();
        assertThat(complet.formations().content()).extracting(StatistiquesResponse.StatistiquesFormation::formationId)
                .containsExactly(a3, aMajuscules, a1, b1, a2);
        // La somme des lignes de détail redonne les totaux : aucune ligne n'est multipliée ni perdue.
        var lignes = complet.formations().content();
        assertThat(lignes.stream().mapToLong(l -> l.sessions().placesOffertes()).sum())
                .isEqualTo(complet.indicateurs().sessions().placesOffertes());
        assertThat(lignes.stream().mapToLong(l -> l.sessions().inscriptionsRetenues()).sum())
                .isEqualTo(complet.indicateurs().sessions().inscriptionsRetenues());
        assertThat(lignes.stream().mapToLong(l -> l.qcm().tentatives()).sum())
                .isEqualTo(complet.indicateurs().qcm().tentatives());
        assertThat(lignes.stream().mapToLong(l -> l.certifications().validesALaDateDuCalcul()).sum())
                .isEqualTo(complet.indicateurs().certifications().validesALaDateDuCalcul());
        assertThat(lignes.stream().mapToLong(l -> l.simulations().terminees()).sum())
                .isEqualTo(complet.indicateurs().simulations().terminees());
    }

    @Test
    void laSerieJournaliereRespecteLesBornesUtc() {
        authentifier(SUB_A, "FORMATEUR");
        StatistiquesResponse reponse = service.calculer(LocalDate.parse("2026-03-01"),
                LocalDate.parse("2026-03-31"), null, 0, 20);

        assertThat(reponse.periode().granularite()).isEqualTo(Granularite.JOUR);
        List<PointSerie> serie = reponse.series();
        assertThat(serie).hasSize(31);
        assertThat(serie.getFirst().debut()).isEqualTo(LocalDate.parse("2026-03-01"));
        assertThat(serie.getLast().fin()).isEqualTo(LocalDate.parse("2026-03-31"));

        PointSerie premier = point(serie, "2026-03-01");
        assertThat(premier.simulationsTerminees()).isEqualTo(1);           // terminée à 00:00:00Z pile
        assertThat(premier.scoreMoyenSimulationsTerminees()).isEqualByComparingTo("90.00");
        PointSerie dix = point(serie, "2026-03-10");
        assertThat(dix.sessions()).isEqualTo(1);
        assertThat(dix.placesOffertes()).isEqualTo(10);
        assertThat(dix.inscriptionsRetenues()).isEqualTo(3);
        assertThat(dix.tauxRemplissage()).isEqualByComparingTo("30.00");
        PointSerie vingt = point(serie, "2026-03-20");
        assertThat(vingt.placesOffertes()).isEqualTo(5);
        assertThat(vingt.tauxRemplissage()).isEqualByComparingTo("0.00"); // session sans inscrit
        PointSerie dernier = point(serie, "2026-03-31");
        assertThat(dernier.formationsCreees()).isEqualTo(1);               // 23:59:59.999999Z incluse
        assertThat(dernier.tentativesQcm()).isEqualTo(1);
        assertThat(dernier.certificationsDelivrees()).isEqualTo(1);
        assertThat(dernier.simulationsDemarrees()).isEqualTo(1);
        assertThat(dernier.simulationsTerminees()).isZero();               // terminée le 1er avril
        PointSerie vide = point(serie, "2026-03-12");
        assertThat(vide.inscriptions()).isZero();
        assertThat(vide.tauxRemplissage()).isNull();
        assertThat(vide.tauxReussiteQcm()).isNull();
        assertThat(vide.scoreMoyenQcm()).isNull();

        verifierSommesDeSerie(reponse);
    }

    @Test
    void laSerieHebdomadaireUtiliseDesSemainesIsoTronquees() {
        authentifier(SUB_A, "FORMATEUR");
        // 2026-01-01 est un jeudi ; 2026-03-30 un lundi.
        StatistiquesResponse reponse = service.calculer(LocalDate.parse("2026-01-01"),
                LocalDate.parse("2026-03-31"), null, 0, 20);

        assertThat(reponse.periode().granularite()).isEqualTo(Granularite.SEMAINE);
        assertThat(reponse.periode().nombreJours()).isEqualTo(90);
        List<PointSerie> serie = reponse.series();
        assertThat(serie).hasSize(14);
        assertThat(serie.getFirst().debut()).isEqualTo(LocalDate.parse("2026-01-01"));
        assertThat(serie.getFirst().fin()).isEqualTo(LocalDate.parse("2026-01-04"));
        assertThat(serie.getLast().debut()).isEqualTo(LocalDate.parse("2026-03-30"));
        assertThat(serie.getLast().fin()).isEqualTo(LocalDate.parse("2026-03-31"));

        PointSerie semaineJanvier = point(serie, "2026-01-05");
        assertThat(semaineJanvier.certificationsDelivrees()).isEqualTo(1);
        // Lundi 23 février - dimanche 1er mars : inscription de L3 (27/02), démarrage (27/02) et fin (01/03).
        PointSerie finFevrier = point(serie, "2026-02-23");
        assertThat(finFevrier.fin()).isEqualTo(LocalDate.parse("2026-03-01"));
        assertThat(finFevrier.inscriptions()).isEqualTo(1);
        assertThat(finFevrier.simulationsDemarrees()).isEqualTo(1);
        assertThat(finFevrier.simulationsTerminees()).isEqualTo(1);
        assertThat(finFevrier.sessions()).isEqualTo(1);                   // session du 28/02 23:59:59.999999
        PointSerie debutMars = point(serie, "2026-03-02");
        assertThat(debutMars.inscriptions()).isEqualTo(3);
        assertThat(debutMars.apprenantsDistincts()).isEqualTo(2);
        assertThat(debutMars.formationsCreees()).isEqualTo(1);
        assertThat(debutMars.tentativesQcm()).isEqualTo(2);
        assertThat(debutMars.tauxReussiteQcm()).isEqualByComparingTo("50.00");
        assertThat(debutMars.scoreMoyenQcm()).isEqualByComparingTo("70.00");

        verifierSommesDeSerie(reponse);
    }

    @Test
    void leNombreDeRequetesNeDependPasDeLaTailleDeLaPage() {
        authentifier(SUB_A, "ADMIN");
        LocalDate du = LocalDate.parse("2026-01-01");
        LocalDate au = LocalDate.parse("2026-03-31");
        service.calculer(du, au, null, 0, 1);  // préchauffage

        long unique = requetesSelect(() -> service.calculer(du, au, null, 0, 1));
        long cinquante = requetesSelect(() -> service.calculer(du, au, null, 0, 50));
        long filtre = requetesSelect(() -> service.calculer(du, au, a1, 0, 50));

        assertThat(cinquante).isEqualTo(unique);
        assertThat(filtre).isEqualTo(unique);
        assertThat(unique).isLessThanOrEqualTo(30);
        System.out.printf("[statistiques] requêtes SELECT par appel : %d%n", unique);
    }

    // ------------------------------------------------------------------ outils

    private static void verifierSommesDeSerie(StatistiquesResponse reponse) {
        var serie = reponse.series();
        var indicateurs = reponse.indicateurs();
        assertThat(serie.stream().mapToLong(PointSerie::formationsCreees).sum())
                .isEqualTo(indicateurs.formations().creeesSurPeriode());
        assertThat(serie.stream().mapToLong(PointSerie::sessions).sum()).isEqualTo(indicateurs.sessions().sessions());
        assertThat(serie.stream().mapToLong(PointSerie::placesOffertes).sum())
                .isEqualTo(indicateurs.sessions().placesOffertes());
        assertThat(serie.stream().mapToLong(PointSerie::inscriptionsRetenues).sum())
                .isEqualTo(indicateurs.sessions().inscriptionsRetenues());
        assertThat(serie.stream().mapToLong(PointSerie::inscriptions).sum())
                .isEqualTo(indicateurs.inscriptions().inscriptions());
        assertThat(serie.stream().mapToLong(PointSerie::tentativesQcm).sum()).isEqualTo(indicateurs.qcm().tentatives());
        assertThat(serie.stream().mapToLong(PointSerie::certificationsDelivrees).sum())
                .isEqualTo(indicateurs.certifications().delivreesSurPeriode());
        assertThat(serie.stream().mapToLong(PointSerie::simulationsDemarrees).sum())
                .isEqualTo(indicateurs.simulations().demarrees());
        assertThat(serie.stream().mapToLong(PointSerie::simulationsTerminees).sum())
                .isEqualTo(indicateurs.simulations().terminees());
    }

    private static PointSerie point(List<PointSerie> serie, String debut) {
        LocalDate date = LocalDate.parse(debut);
        return serie.stream().filter(p -> p.debut().equals(date)).findFirst().orElseThrow();
    }

    /** Compteur serveur MySQL Com_select : seul ce test sollicite le conteneur pendant la mesure. */
    private long requetesSelect(Runnable appel) {
        long avant = comSelect();
        appel.run();
        return comSelect() - avant;
    }

    private long comSelect() {
        return Long.parseLong(jdbc.queryForObject("SHOW GLOBAL STATUS LIKE 'Com_select'",
                (rs, i) -> rs.getString(2)));
    }

    private static String sansChampsVariables(String json) {
        return json.replaceAll("\"(instance|correlationId|timestamp)\":\"[^\"]*\",?", "");
    }

    private static RequestPostProcessor jeton(String subject, String... roles) {
        return jwt().jwt(token -> token.subject(subject)
                        .claim("realm_access", Map.of("roles", List.of(roles))))
                .authorities(Arrays.stream(roles)
                        .<org.springframework.security.core.GrantedAuthority>map(role ->
                                new SimpleGrantedAuthority("ROLE_" + role))
                        .toList());
    }

    private static void authentifier(String subject, String... roles) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("integration-token")
                .header("alg", "none")
                .subject(subject)
                .claim("realm_access", Map.of("roles", List.of(roles)))
                .issuedAt(now)
                .expiresAt(now.plusSeconds(60))
                .build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt,
                Arrays.stream(roles).map(role -> new SimpleGrantedAuthority("ROLE_" + role)).toList()));
    }

    private static LocalDateTime utc(String instant) {
        return LocalDateTime.ofInstant(Instant.parse(instant), ZoneOffset.UTC);
    }

    private UUID formation(String titre, String statut, String proprietaire, String creeLe) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO formation (id, titre, prerequis, statut, cree_par, cree_le, version) "
                + "VALUES (UUID_TO_BIN(?), ?, 'Aucun', ?, ?, ?, 0)", id.toString(), titre, statut, proprietaire,
                utc(creeLe));
        return id;
    }

    private UUID session(UUID formation, String dateDebut, int capacite) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO session_formation (id, formation_id, date_debut, capacite, version) "
                + "VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, 0)", id.toString(), formation.toString(),
                utc(dateDebut), capacite);
        return id;
    }

    private void inscription(UUID session, String apprenant, String inscritLe) {
        jdbc.update("INSERT INTO inscription_session (id, session_id, apprenant_user_id, inscrit_le) "
                + "VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?)", UUID.randomUUID().toString(), session.toString(),
                apprenant, utc(inscritLe));
    }

    private UUID evaluation(UUID formation, String proprietaire) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO evaluation (id, formation_id, score_minimal, cree_par, cree_le, version) "
                + "VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), 70, ?, ?, 0)", id.toString(), formation.toString(),
                proprietaire, utc("2026-01-01T00:00:00Z"));
        return id;
    }

    private void tentative(UUID evaluation, String apprenant, String score, boolean reussie, String soumiseLe) {
        jdbc.update("INSERT INTO evaluation_attempt (id, evaluation_id, apprenant_user_id, score_sur_100, reussie, "
                + "soumise_le, version) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, ?, ?, 0)",
                UUID.randomUUID().toString(), evaluation.toString(), apprenant, new BigDecimal(score), reussie,
                utc(soumiseLe));
    }

    private void certification(UUID evaluation, String titulaire, String delivreeLe, LocalDate valideJusquAu) {
        jdbc.update("INSERT INTO certification (id, evaluation_id, titulaire_user_id, date_delivrance, "
                + "valide_jusqu_au, version) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, ?, 0)",
                UUID.randomUUID().toString(), evaluation.toString(), titulaire, utc(delivreeLe), valideJusquAu);
    }

    private UUID scenario(UUID formation, UUID cle, int revision, String statut) {
        UUID id = UUID.randomUUID();
        jdbc.update("INSERT INTO simulation_scenario (id, scenario_key, formation_id, revision, statut, titre, "
                + "cree_par, cree_le, version) VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, "
                + "'Scénario', 'auteur', ?, 0)", id.toString(), cle.toString(), formation.toString(), revision,
                statut, utc("2026-01-01T00:00:00Z"));
        return id;
    }

    private void execution(UUID revision, String apprenant, String statut, String score, String commenceeLe,
                           String termineeLe) {
        jdbc.update("INSERT INTO simulation_execution (id, scenario_revision_id, apprenant_user_id, statut, "
                + "score_sur_100, commencee_le, terminee_le, version) "
                + "VALUES (UUID_TO_BIN(?), UUID_TO_BIN(?), ?, ?, ?, ?, ?, 0)",
                UUID.randomUUID().toString(), revision.toString(), apprenant, statut,
                score == null ? null : new BigDecimal(score), utc(commenceeLe),
                termineeLe == null ? null : utc(termineeLe));
    }
}
