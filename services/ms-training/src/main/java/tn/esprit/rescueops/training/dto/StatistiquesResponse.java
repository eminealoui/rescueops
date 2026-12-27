package tn.esprit.rescueops.training.dto;

import tn.esprit.rescueops.training.domain.StatutFormation;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Tableau de bord statistique MS6.
 * <p>
 * Conventions : un compteur sans donnée vaut 0; un taux ou une moyenne sans dénominateur vaut {@code null}.
 * Les taux sont exprimés sur 100 et, comme les moyennes, arrondis à deux décimales ({@code HALF_UP}).
 * Aucun identifiant d'apprenant ni de titulaire n'est exposé.
 */
public record StatistiquesResponse(Perimetre perimetre, Periode periode, Instant calculeLe,
                                   Indicateurs indicateurs, List<PointSerie> series,
                                   TrainingPageResponse<StatistiquesFormation> formations) {

    /** Formations prises en compte : toutes pour ADMIN, celles créées par le formateur sinon. */
    public enum Portee { TOUTES_FORMATIONS, FORMATIONS_DU_FORMATEUR }

    public enum Granularite { JOUR, SEMAINE }

    /** @param formationId filtre facultatif demandé, {@code null} sans filtre */
    public record Perimetre(Portee portee, UUID formationId) {
    }

    /**
     * @param du             première date civile UTC incluse
     * @param au             dernière date civile UTC incluse
     * @param debutInclus    borne basse de l'intervalle UTC semi-ouvert
     * @param finExclue      borne haute exclue de l'intervalle UTC semi-ouvert
     * @param granularite    JOUR jusqu'à 31 jours inclus, SEMAINE (ISO, lundi-dimanche, tronquée aux bornes) au-delà
     */
    public record Periode(LocalDate du, LocalDate au, Instant debutInclus, Instant finExclue, int nombreJours,
                          Granularite granularite) {
    }

    public record Indicateurs(IndicateursFormations formations, IndicateursSessions sessions,
                              IndicateursInscriptions inscriptions, IndicateursQcm qcm,
                              IndicateursCertifications certifications, IndicateursSimulations simulations) {
    }

    /**
     * Stock courant par statut (sans historique des publications) et flux des créations ({@code creeLe}).
     */
    public record IndicateursFormations(long total, long brouillons, long publiees, long archivees,
                                        long creeesSurPeriode) {
    }

    /**
     * Sessions dont {@code dateDebut} est dans la période. {@code inscriptionsRetenues} compte toutes les
     * inscriptions existantes de ces sessions à la date du calcul (le modèle n'a pas de statut d'inscription).
     * Une inscription n'est pas une présence effective.
     */
    public record IndicateursSessions(long sessions, long sessionsSansInscrit, long placesOffertes,
                                      long inscriptionsRetenues, BigDecimal tauxRemplissage) {
    }

    /** Inscriptions dont {@code inscritLe} est dans la période, et apprenants distincts parmi elles. */
    public record IndicateursInscriptions(long inscriptions, long apprenantsDistincts) {
    }

    /** Tentatives QCM dont {@code soumiseLe} est dans la période; score moyen par tentative. */
    public record IndicateursQcm(long tentatives, long reussies, BigDecimal tauxReussite, BigDecimal scoreMoyen) {
    }

    /**
     * {@code delivreesSurPeriode} : flux selon {@code dateDelivrance} (un renouvellement est une délivrance).
     * {@code validesALaDateDuCalcul} : stock dont {@code valideJusquAu} (inclus) n'est pas dépassé à la date UTC du
     * calcul, indépendamment de la période.
     */
    public record IndicateursCertifications(long delivreesSurPeriode, long validesALaDateDuCalcul) {
    }

    /**
     * Démarrages selon {@code commenceeLe} et achèvements selon {@code termineeLe}, révisions archivées comprises.
     * Le score moyen porte sur les exécutions terminées dans la période. Aucun taux d'achèvement n'est calculé, car
     * les deux populations diffèrent.
     */
    public record IndicateursSimulations(long demarrees, long terminees, BigDecimal scoreMoyenTerminees) {
    }

    /** Point de série; {@code debut} et {@code fin} sont des dates civiles UTC inclusives. */
    public record PointSerie(LocalDate debut, LocalDate fin, long formationsCreees, long sessions,
                             long placesOffertes, long inscriptionsRetenues, BigDecimal tauxRemplissage,
                             long inscriptions, long apprenantsDistincts, long tentativesQcm, long tentativesReussies,
                             BigDecimal tauxReussiteQcm, BigDecimal scoreMoyenQcm, long certificationsDelivrees,
                             long simulationsDemarrees, long simulationsTerminees,
                             BigDecimal scoreMoyenSimulationsTerminees) {
    }

    /** Détail d'une formation autorisée, avec les mêmes règles que les indicateurs globaux. */
    public record StatistiquesFormation(UUID formationId, String titre, StatutFormation statut, Instant creeLe,
                                        IndicateursSessions sessions, IndicateursInscriptions inscriptions,
                                        IndicateursQcm qcm, IndicateursCertifications certifications,
                                        IndicateursSimulations simulations) {
    }
}
