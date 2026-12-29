package tn.esprit.rescueops.training.service;

import tn.esprit.rescueops.common.error.BadRequestException;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.Granularite;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;

/**
 * Période normalisée du tableau de bord statistique.
 * <p>
 * Les dates civiles {@code du} et {@code au} sont inclusives et interprétées en UTC. Elles sont converties en
 * intervalle semi-ouvert {@code [du 00:00:00Z ; au+1 00:00:00Z[}. Jusqu'à {@value #JOURS_MAX_SERIE_JOURNALIERE}
 * jours inclus, la série est journalière. Au-delà, elle est hebdomadaire : semaines ISO du lundi au dimanche,
 * la première et la dernière étant tronquées aux bornes de la période.
 */
record PeriodeStatistiques(LocalDate du, LocalDate au, Instant debutInclus, Instant finExclue,
                           int nombreJours, Granularite granularite) {

    static final int JOURS_PAR_DEFAUT = 30;
    static final int JOURS_MAX = 366;
    static final int JOURS_MAX_SERIE_JOURNALIERE = 31;

    /** Un intervalle de la série : dates civiles UTC inclusives. */
    record Intervalle(LocalDate debut, LocalDate fin) {
    }

    /**
     * Normalise les paramètres reçus. Sans {@code au}, la fin est la date UTC du calcul. Sans {@code du}, la
     * période couvre {@value #JOURS_PAR_DEFAUT} jours se terminant à {@code au}.
     */
    static PeriodeStatistiques normaliser(LocalDate du, LocalDate au, LocalDate aujourdhuiUtc) {
        LocalDate fin = au != null ? au : aujourdhuiUtc;
        LocalDate debut = du != null ? du : fin.minusDays(JOURS_PAR_DEFAUT - 1L);
        if (debut.isAfter(fin)) {
            throw new BadRequestException("PERIODE_INVALIDE", "La date du doit précéder ou égaler la date au.");
        }
        long jours = ChronoUnit.DAYS.between(debut, fin) + 1;
        if (jours > JOURS_MAX) {
            throw new BadRequestException("PERIODE_TROP_LONGUE",
                    "La période ne peut pas dépasser " + JOURS_MAX + " jours.");
        }
        Granularite granularite = jours <= JOURS_MAX_SERIE_JOURNALIERE ? Granularite.JOUR : Granularite.SEMAINE;
        return new PeriodeStatistiques(debut, fin, debut.atStartOfDay(ZoneOffset.UTC).toInstant(),
                fin.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant(), (int) jours, granularite);
    }

    /** Intervalles consécutifs couvrant exactement la période, sans trou ni chevauchement. */
    List<Intervalle> intervalles() {
        List<Intervalle> resultat = new ArrayList<>();
        LocalDate courant = du;
        while (!courant.isAfter(au)) {
            LocalDate finIntervalle = granularite == Granularite.JOUR
                    ? courant
                    : min(courant.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY)), au);
            resultat.add(new Intervalle(courant, finIntervalle));
            courant = finIntervalle.plusDays(1);
        }
        return resultat;
    }

    /**
     * Clé SQL calculée par MySQL pour une date UTC : le jour lui-même, ou le lundi de sa semaine ISO. Cette
     * méthode associe la clé à l'intervalle tronqué correspondant.
     */
    LocalDate debutIntervalle(LocalDate cleSql) {
        return cleSql.isBefore(du) ? du : cleSql;
    }

    private static LocalDate min(LocalDate a, LocalDate b) {
        return a.isBefore(b) ? a : b;
    }
}
