package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.Test;
import tn.esprit.rescueops.common.error.BadRequestException;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.Granularite;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PeriodeStatistiquesTest {

    private static final LocalDate AUJOURDHUI = LocalDate.parse("2026-12-27");

    @Test
    void parDefautLaPeriodeCouvreTrenteJoursInclusJusquAuJourUtcDuCalcul() {
        var periode = PeriodeStatistiques.normaliser(null, null, AUJOURDHUI);

        assertThat(periode.du()).isEqualTo(LocalDate.parse("2026-11-28"));
        assertThat(periode.au()).isEqualTo(AUJOURDHUI);
        assertThat(periode.nombreJours()).isEqualTo(30);
        assertThat(periode.granularite()).isEqualTo(Granularite.JOUR);
        assertThat(periode.intervalles()).hasSize(30);
    }

    @Test
    void lesDatesCivilesInclusivesDeviennentUnIntervalleUtcSemiOuvert() {
        var periode = PeriodeStatistiques.normaliser(LocalDate.parse("2026-03-01"), LocalDate.parse("2026-03-31"),
                AUJOURDHUI);

        assertThat(periode.debutInclus()).isEqualTo(Instant.parse("2026-03-01T00:00:00Z"));
        assertThat(periode.finExclue()).isEqualTo(Instant.parse("2026-04-01T00:00:00Z"));
        assertThat(periode.nombreJours()).isEqualTo(31);
    }

    @Test
    void sansDuLaPeriodeFaitTrenteJoursSeTerminantAAu() {
        var periode = PeriodeStatistiques.normaliser(null, LocalDate.parse("2026-01-30"), AUJOURDHUI);

        assertThat(periode.du()).isEqualTo(LocalDate.parse("2026-01-01"));
        assertThat(periode.nombreJours()).isEqualTo(30);
    }

    @Test
    void unJourUniqueEstAccepte() {
        var periode = PeriodeStatistiques.normaliser(AUJOURDHUI, AUJOURDHUI, AUJOURDHUI);

        assertThat(periode.nombreJours()).isEqualTo(1);
        assertThat(periode.intervalles()).containsExactly(new PeriodeStatistiques.Intervalle(AUJOURDHUI, AUJOURDHUI));
    }

    @Test
    void laSerieEstJournaliereJusquATrenteEtUnJoursPuisHebdomadaire() {
        var trenteEtUn = PeriodeStatistiques.normaliser(LocalDate.parse("2026-01-01"),
                LocalDate.parse("2026-01-31"), AUJOURDHUI);
        var trenteDeux = PeriodeStatistiques.normaliser(LocalDate.parse("2026-01-01"),
                LocalDate.parse("2026-02-01"), AUJOURDHUI);

        assertThat(trenteEtUn.granularite()).isEqualTo(Granularite.JOUR);
        assertThat(trenteEtUn.intervalles()).hasSize(31)
                .allSatisfy(i -> assertThat(i.debut()).isEqualTo(i.fin()));
        assertThat(trenteDeux.granularite()).isEqualTo(Granularite.SEMAINE);
    }

    @Test
    void lesSemainesSontIsoDuLundiAuDimancheEtTronqueesAuxBornes() {
        // 2026-01-01 est un jeudi, 2026-02-03 un mardi.
        var periode = PeriodeStatistiques.normaliser(LocalDate.parse("2026-01-01"), LocalDate.parse("2026-02-03"),
                AUJOURDHUI);

        List<PeriodeStatistiques.Intervalle> intervalles = periode.intervalles();
        assertThat(intervalles).containsExactly(
                new PeriodeStatistiques.Intervalle(LocalDate.parse("2026-01-01"), LocalDate.parse("2026-01-04")),
                new PeriodeStatistiques.Intervalle(LocalDate.parse("2026-01-05"), LocalDate.parse("2026-01-11")),
                new PeriodeStatistiques.Intervalle(LocalDate.parse("2026-01-12"), LocalDate.parse("2026-01-18")),
                new PeriodeStatistiques.Intervalle(LocalDate.parse("2026-01-19"), LocalDate.parse("2026-01-25")),
                new PeriodeStatistiques.Intervalle(LocalDate.parse("2026-01-26"), LocalDate.parse("2026-02-01")),
                new PeriodeStatistiques.Intervalle(LocalDate.parse("2026-02-02"), LocalDate.parse("2026-02-03")));
        // Clé SQL = lundi ISO ; la première semaine commence avant la période et se rattache à son début tronqué.
        assertThat(periode.debutIntervalle(LocalDate.parse("2025-12-29"))).isEqualTo(LocalDate.parse("2026-01-01"));
        assertThat(periode.debutIntervalle(LocalDate.parse("2026-02-02"))).isEqualTo(LocalDate.parse("2026-02-02"));
    }

    @Test
    void troisCentSoixanteSixJoursSontAcceptesMaisPasTroisCentSoixanteSept() {
        var max = PeriodeStatistiques.normaliser(LocalDate.parse("2024-01-01"), LocalDate.parse("2024-12-31"),
                AUJOURDHUI);
        assertThat(max.nombreJours()).isEqualTo(366);
        assertThat(max.intervalles().getFirst().debut()).isEqualTo(LocalDate.parse("2024-01-01"));
        assertThat(max.intervalles().getLast().fin()).isEqualTo(LocalDate.parse("2024-12-31"));

        assertThatThrownBy(() -> PeriodeStatistiques.normaliser(LocalDate.parse("2024-01-01"),
                LocalDate.parse("2025-01-01"), AUJOURDHUI))
                .isInstanceOf(BadRequestException.class)
                .extracting("code").isEqualTo("PERIODE_TROP_LONGUE");
    }

    @Test
    void duPosterieurAAuEstRefuse() {
        assertThatThrownBy(() -> PeriodeStatistiques.normaliser(LocalDate.parse("2026-02-02"),
                LocalDate.parse("2026-02-01"), AUJOURDHUI))
                .isInstanceOf(BadRequestException.class)
                .extracting("code").isEqualTo("PERIODE_INVALIDE");
        assertThatThrownBy(() -> PeriodeStatistiques.normaliser(AUJOURDHUI.plusDays(1), null, AUJOURDHUI))
                .isInstanceOf(BadRequestException.class)
                .extracting("code").isEqualTo("PERIODE_INVALIDE");
    }

    @Test
    void tauxEtMoyennesSansDenominateurSontNulsEtArrondisHalfUp() {
        assertThat(StatistiquesService.taux(0, 0)).isNull();
        assertThat(StatistiquesService.moyenne(BigDecimal.ZERO, 0)).isNull();
        assertThat(StatistiquesService.taux(0, 5)).isEqualByComparingTo("0.00");
        assertThat(StatistiquesService.taux(2, 3)).isEqualTo(new BigDecimal("66.67"));
        assertThat(StatistiquesService.taux(1, 8)).isEqualTo(new BigDecimal("12.50"));
        assertThat(StatistiquesService.moyenne(new BigDecimal("225.50"), 4)).isEqualTo(new BigDecimal("56.38"));
    }
}
