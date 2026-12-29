package tn.esprit.rescueops.training.service;

import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BadRequestException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.dto.StatistiquesResponse;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.IndicateursCertifications;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.IndicateursFormations;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.IndicateursInscriptions;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.IndicateursQcm;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.IndicateursSessions;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.IndicateursSimulations;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.PointSerie;
import tn.esprit.rescueops.training.dto.StatistiquesResponse.StatistiquesFormation;
import tn.esprit.rescueops.training.dto.TrainingPageResponse;
import tn.esprit.rescueops.training.repository.StatistiquesRepository;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.AgregatAchevements;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.AgregatInscriptions;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.AgregatQcm;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.AgregatSessions;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.LigneFormation;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.Portee;
import tn.esprit.rescueops.training.repository.StatistiquesRepository.Regroupement;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Tableau de bord statistique MS6, réservé à ADMIN (toutes les formations) et au FORMATEUR (formations dont il est
 * le créateur exact). Le nombre de requêtes SQL est constant : il ne dépend ni de la taille de la page ni de la
 * longueur de la période.
 */
@Service
public class StatistiquesService {

    static final int MAX_PAGE_SIZE = 100;

    private final StatistiquesRepository repository;
    private final Clock clock;

    public StatistiquesService(StatistiquesRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /**
     * Calcule le tableau de bord. Toutes les lectures partagent une transaction en lecture seule
     * {@code REPEATABLE READ} : sous InnoDB, elles voient le même instantané cohérent.
     */
    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public StatistiquesResponse calculer(LocalDate du, LocalDate au, UUID formationId, int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BadRequestException("PAGINATION_INVALIDE",
                    "page doit être positif et size doit être compris entre 1 et 100.");
        }
        CurrentUser user = CurrentUser.current()
                .orElseThrow(() -> new AccessDeniedException("Authentification requise"));
        // ADMIN est prioritaire lorsque le jeton porte plusieurs rôles.
        Portee portee;
        StatistiquesResponse.Portee porteeAffichee;
        if (user.has(Role.ADMIN)) {
            portee = new Portee(null, formationId);
            porteeAffichee = StatistiquesResponse.Portee.TOUTES_FORMATIONS;
        } else if (user.has(Role.FORMATEUR) && user.keycloakId() != null && !user.keycloakId().isBlank()) {
            portee = new Portee(user.keycloakId(), formationId);
            porteeAffichee = StatistiquesResponse.Portee.FORMATIONS_DU_FORMATEUR;
        } else {
            throw new AccessDeniedException("Accès réservé au formateur et à l'administrateur.");
        }

        Instant calculeLe = clock.instant();
        LocalDate aujourdhuiUtc = LocalDate.ofInstant(calculeLe, ZoneOffset.UTC);
        PeriodeStatistiques periode = PeriodeStatistiques.normaliser(du, au, aujourdhuiUtc);

        long totalFormations = repository.compterFormations(portee);
        if (formationId != null && totalFormations == 0) {
            // Même réponse pour une formation absente et pour une formation hors périmètre.
            throw new NotFoundException("Formation introuvable");
        }

        Instant debut = periode.debutInclus();
        Instant fin = periode.finExclue();
        var indicateurs = indicateursGlobaux(portee, debut, fin, aujourdhuiUtc);
        List<PointSerie> series = series(portee, periode);
        var formations = detail(portee, page, size, totalFormations, debut, fin, aujourdhuiUtc);

        return new StatistiquesResponse(
                new StatistiquesResponse.Perimetre(porteeAffichee, formationId),
                new StatistiquesResponse.Periode(periode.du(), periode.au(), debut, fin, periode.nombreJours(),
                        periode.granularite()),
                calculeLe, indicateurs, series, formations);
    }

    private StatistiquesResponse.Indicateurs indicateursGlobaux(Portee portee, Instant debut, Instant fin,
                                                              LocalDate aujourdhuiUtc) {
        Regroupement<String> total = Regroupement.total();
        var f = repository.formations(portee, debut, fin);
        return new StatistiquesResponse.Indicateurs(
                new IndicateursFormations(f.total(), f.brouillons(), f.publiees(), f.archivees(), f.creees()),
                sessions(unique(repository.sessions(portee, total, debut, fin), AgregatSessions.VIDE)),
                inscriptions(unique(repository.inscriptions(portee, total, debut, fin), AgregatInscriptions.VIDE)),
                qcm(unique(repository.qcm(portee, total, debut, fin), AgregatQcm.VIDE)),
                new IndicateursCertifications(
                        unique(repository.certificationsDelivrees(portee, total, debut, fin), 0L),
                        unique(repository.certificationsValides(portee, total, aujourdhuiUtc), 0L)),
                simulations(unique(repository.simulationsDemarrees(portee, total, debut, fin), 0L),
                        unique(repository.simulationsTerminees(portee, total, debut, fin), AgregatAchevements.VIDE)));
    }

    private List<PointSerie> series(Portee portee, PeriodeStatistiques periode) {
        Instant debut = periode.debutInclus();
        Instant fin = periode.finExclue();
        Regroupement<LocalDate> r = Regroupement.parIntervalle(periode.granularite());
        Map<LocalDate, Long> creees = rebaser(periode, repository.formationsCreees(portee, periode.granularite(),
                debut, fin));
        Map<LocalDate, AgregatSessions> sessions = rebaser(periode, repository.sessions(portee, r, debut, fin));
        Map<LocalDate, AgregatInscriptions> inscriptions = rebaser(periode,
                repository.inscriptions(portee, r, debut, fin));
        Map<LocalDate, AgregatQcm> qcm = rebaser(periode, repository.qcm(portee, r, debut, fin));
        Map<LocalDate, Long> certifications = rebaser(periode,
                repository.certificationsDelivrees(portee, r, debut, fin));
        Map<LocalDate, Long> demarrees = rebaser(periode, repository.simulationsDemarrees(portee, r, debut, fin));
        Map<LocalDate, AgregatAchevements> terminees = rebaser(periode,
                repository.simulationsTerminees(portee, r, debut, fin));

        return periode.intervalles().stream().map(intervalle -> {
            LocalDate cle = intervalle.debut();
            var s = sessions(sessions.getOrDefault(cle, AgregatSessions.VIDE));
            var i = inscriptions.getOrDefault(cle, AgregatInscriptions.VIDE);
            var q = qcm(qcm.getOrDefault(cle, AgregatQcm.VIDE));
            var sim = simulations(demarrees.getOrDefault(cle, 0L), terminees.getOrDefault(cle, AgregatAchevements.VIDE));
            return new PointSerie(intervalle.debut(), intervalle.fin(), creees.getOrDefault(cle, 0L),
                    s.sessions(), s.placesOffertes(), s.inscriptionsRetenues(), s.tauxRemplissage(),
                    i.inscriptions(), i.apprenantsDistincts(), q.tentatives(), q.reussies(), q.tauxReussite(),
                    q.scoreMoyen(), certifications.getOrDefault(cle, 0L), sim.demarrees(), sim.terminees(),
                    sim.scoreMoyenTerminees());
        }).toList();
    }

    private TrainingPageResponse<StatistiquesFormation> detail(Portee portee, int page, int size, long total,
                                                               Instant debut, Instant fin, LocalDate aujourdhuiUtc) {
        List<LigneFormation> lignes = total == 0 ? List.of() : repository.pageFormations(portee, page, size);
        List<UUID> ids = lignes.stream().map(LigneFormation::id).toList();
        Regroupement<UUID> r = Regroupement.parFormation(ids);
        Map<UUID, AgregatSessions> sessions = repository.sessions(portee, r, debut, fin);
        Map<UUID, AgregatInscriptions> inscriptions = repository.inscriptions(portee, r, debut, fin);
        Map<UUID, AgregatQcm> qcm = repository.qcm(portee, r, debut, fin);
        Map<UUID, Long> delivrees = repository.certificationsDelivrees(portee, r, debut, fin);
        Map<UUID, Long> valides = repository.certificationsValides(portee, r, aujourdhuiUtc);
        Map<UUID, Long> demarrees = repository.simulationsDemarrees(portee, r, debut, fin);
        Map<UUID, AgregatAchevements> terminees = repository.simulationsTerminees(portee, r, debut, fin);

        List<StatistiquesFormation> contenu = lignes.stream().map(ligne -> {
            UUID id = ligne.id();
            return new StatistiquesFormation(id, ligne.titre(), ligne.statut(), ligne.creeLe(),
                    sessions(sessions.getOrDefault(id, AgregatSessions.VIDE)),
                    inscriptions(inscriptions.getOrDefault(id, AgregatInscriptions.VIDE)),
                    qcm(qcm.getOrDefault(id, AgregatQcm.VIDE)),
                    new IndicateursCertifications(delivrees.getOrDefault(id, 0L), valides.getOrDefault(id, 0L)),
                    simulations(demarrees.getOrDefault(id, 0L), terminees.getOrDefault(id, AgregatAchevements.VIDE)));
        }).toList();

        int totalPages = (int) ((total + size - 1) / size);
        return new TrainingPageResponse<>(contenu, page, size, total, totalPages, page == 0,
                page >= totalPages - 1);
    }

    // ------------------------------------------------------------------ conversions

    private static IndicateursSessions sessions(AgregatSessions a) {
        return new IndicateursSessions(a.sessions(), a.sansInscrit(), a.places(), a.inscrits(),
                taux(a.inscrits(), a.places()));
    }

    private static IndicateursInscriptions inscriptions(AgregatInscriptions a) {
        return new IndicateursInscriptions(a.inscriptions(), a.apprenantsDistincts());
    }

    private static IndicateursQcm qcm(AgregatQcm a) {
        return new IndicateursQcm(a.tentatives(), a.reussies(), taux(a.reussies(), a.tentatives()),
                moyenne(a.sommeScores(), a.tentatives()));
    }

    private static IndicateursSimulations simulations(long demarrees, AgregatAchevements a) {
        return new IndicateursSimulations(demarrees, a.terminees(), moyenne(a.sommeScores(), a.notees()));
    }

    /** 100 × numérateur / dénominateur, arrondi HALF_UP à deux décimales; {@code null} sans dénominateur. */
    static BigDecimal taux(long numerateur, long denominateur) {
        if (denominateur == 0) {
            return null;
        }
        return BigDecimal.valueOf(numerateur).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(denominateur), 2, RoundingMode.HALF_UP);
    }

    /** Moyenne arrondie HALF_UP à deux décimales; {@code null} sans élément. */
    static BigDecimal moyenne(BigDecimal somme, long nombre) {
        if (nombre == 0) {
            return null;
        }
        return somme.divide(BigDecimal.valueOf(nombre), 2, RoundingMode.HALF_UP);
    }

    private static <V> V unique(Map<String, V> agregat, V vide) {
        return agregat.values().stream().findFirst().orElse(vide);
    }

    /** Associe chaque clé SQL (jour ou lundi ISO) au début de l'intervalle, éventuellement tronqué, de la série. */
    private static <V> Map<LocalDate, V> rebaser(PeriodeStatistiques periode, Map<LocalDate, V> parCleSql) {
        Map<LocalDate, V> resultat = new java.util.HashMap<>();
        parCleSql.forEach((cle, valeur) -> resultat.put(periode.debutIntervalle(cle), valeur));
        return resultat;
    }
}
