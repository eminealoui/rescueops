package tn.esprit.rescueops.training.service;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BadRequestException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.domain.Certification;
import tn.esprit.rescueops.training.domain.Evaluation;
import tn.esprit.rescueops.training.domain.ExecutionSimulation;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.InscriptionSession;
import tn.esprit.rescueops.training.domain.ScenarioSimulation;
import tn.esprit.rescueops.training.domain.StatutExecutionSimulation;
import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;
import tn.esprit.rescueops.training.domain.TentativeEvaluation;
import tn.esprit.rescueops.training.dto.ConditionCertificationProgressionResponse;
import tn.esprit.rescueops.training.dto.EtapeProgressionResponse;
import tn.esprit.rescueops.training.dto.InscriptionProgressionResponse;
import tn.esprit.rescueops.training.dto.ProgressionFormationResponse;
import tn.esprit.rescueops.training.dto.StatutConditionCertification;
import tn.esprit.rescueops.training.dto.StatutEtapeProgression;
import tn.esprit.rescueops.training.dto.SuiviApprenantResponse;
import tn.esprit.rescueops.training.dto.TrainingPageResponse;
import tn.esprit.rescueops.training.dto.TypeEtapeProgression;
import tn.esprit.rescueops.training.repository.CertificationRepository;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.ExecutionSimulationRepository;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.ScenarioSimulationRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class SuiviPedagogiqueService {

    private static final int MAX_PAGE_SIZE = 100;

    private final FormationRepository formations;
    private final InscriptionSessionRepository inscriptions;
    private final EvaluationRepository evaluations;
    private final TentativeEvaluationRepository tentatives;
    private final ScenarioSimulationRepository scenarios;
    private final ExecutionSimulationRepository executions;
    private final CertificationRepository certifications;
    private final UserDisplayNameResolver displayNames;
    private final Clock clock;

    public SuiviPedagogiqueService(FormationRepository formations, InscriptionSessionRepository inscriptions,
                                   EvaluationRepository evaluations, TentativeEvaluationRepository tentatives,
                                   ScenarioSimulationRepository scenarios, ExecutionSimulationRepository executions,
                                   CertificationRepository certifications, UserDisplayNameResolver displayNames,
                                   Clock clock) {
        this.formations = formations;
        this.inscriptions = inscriptions;
        this.evaluations = evaluations;
        this.tentatives = tentatives;
        this.scenarios = scenarios;
        this.executions = executions;
        this.certifications = certifications;
        this.displayNames = displayNames;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<ProgressionFormationResponse> progressionPersonnelle(int page, int size) {
        String learnerId = currentUser().keycloakId();
        Page<Formation> formationsPage = formations.findInscritesPourApprenant(learnerId, pageRequest(page, size));
        List<UUID> formationIds = formationsPage.getContent().stream().map(Formation::getId).toList();
        if (formationIds.isEmpty()) return TrainingPageResponse.from(formationsPage, ignored -> null);

        List<Evaluation> qcms = evaluations.findByFormation_IdInOrderByCreeLeAsc(formationIds);
        List<ScenarioSimulation> publishedScenarios = scenarios.findByFormation_IdInAndStatutOrderByTitreAsc(
                formationIds, StatutScenarioSimulation.PUBLIEE);
        List<InscriptionSession> learnerRegistrations = inscriptions
                .findBySession_Formation_IdInAndApprenantUserId(formationIds, learnerId);
        List<TentativeEvaluation> learnerAttempts = tentatives
                .findByEvaluation_Formation_IdInAndApprenantUserIdOrderBySoumiseLeDesc(formationIds, learnerId);
        List<ExecutionSimulation> learnerExecutions = executions
                .findByScenario_Formation_IdInAndApprenantUserIdOrderByCommenceeLeDesc(formationIds, learnerId);
        List<Certification> learnerCertifications = certifications
                .findByEvaluation_Formation_IdInAndTitulaireUserIdOrderByDateDelivranceDesc(formationIds, learnerId);

        Map<UUID, List<Evaluation>> qcmsByFormation = group(qcms, evaluation -> evaluation.getFormation().getId());
        Map<UUID, List<ScenarioSimulation>> scenariosByFormation = group(publishedScenarios,
                scenario -> scenario.getFormation().getId());
        Map<UUID, List<InscriptionSession>> registrationsByFormation = group(learnerRegistrations,
                registration -> registration.getSession().getFormation().getId());
        Map<UUID, List<TentativeEvaluation>> attemptsByFormation = group(learnerAttempts,
                attempt -> attempt.getEvaluation().getFormation().getId());
        Map<UUID, List<ExecutionSimulation>> executionsByFormation = group(learnerExecutions,
                execution -> execution.getScenario().getFormation().getId());
        Map<UUID, List<Certification>> certificationsByFormation = group(learnerCertifications,
                certification -> certification.getEvaluation().getFormation().getId());

        return TrainingPageResponse.from(formationsPage, formation -> progression(formation,
                registrationsByFormation.getOrDefault(formation.getId(), List.of()),
                qcmsByFormation.getOrDefault(formation.getId(), List.of()),
                scenariosByFormation.getOrDefault(formation.getId(), List.of()),
                attemptsByFormation.getOrDefault(formation.getId(), List.of()),
                executionsByFormation.getOrDefault(formation.getId(), List.of()),
                certificationsByFormation.getOrDefault(formation.getId(), List.of())));
    }

    @Transactional(readOnly = true)
    public TrainingPageResponse<SuiviApprenantResponse> progressionFormation(UUID formationId, int page, int size) {
        Formation formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        requireFormationOwnerOrAdmin(formation, currentUser());
        Page<String> learnersPage = inscriptions.findDistinctApprenantsParFormation(formationId, pageRequest(page, size));
        List<String> learnerIds = learnersPage.getContent();
        if (learnerIds.isEmpty()) return TrainingPageResponse.from(learnersPage, ignored -> null);

        List<Evaluation> qcms = evaluations.findByFormation_IdOrderByCreeLeAsc(formationId);
        List<ScenarioSimulation> publishedScenarios = scenarios.findByFormation_IdAndStatutOrderByTitreAsc(
                formationId, StatutScenarioSimulation.PUBLIEE);
        List<InscriptionSession> allRegistrations = inscriptions
                .findBySession_Formation_IdAndApprenantUserIdIn(formationId, learnerIds);
        List<TentativeEvaluation> allAttempts = tentatives
                .findByEvaluation_Formation_IdAndApprenantUserIdInOrderBySoumiseLeDesc(formationId, learnerIds);
        List<ExecutionSimulation> allExecutions = executions
                .findByScenario_Formation_IdAndApprenantUserIdInOrderByCommenceeLeDesc(formationId, learnerIds);
        List<Certification> allCertifications = certifications
                .findByEvaluation_Formation_IdAndTitulaireUserIdInOrderByDateDelivranceDesc(formationId, learnerIds);

        Map<String, List<InscriptionSession>> registrationsByLearner = group(allRegistrations,
                InscriptionSession::getApprenantUserId);
        Map<String, List<TentativeEvaluation>> attemptsByLearner = group(allAttempts,
                TentativeEvaluation::getApprenantUserId);
        Map<String, List<ExecutionSimulation>> executionsByLearner = group(allExecutions,
                ExecutionSimulation::getApprenantUserId);
        Map<String, List<Certification>> certificationsByLearner = group(allCertifications,
                Certification::getTitulaireUserId);

        Page<SuiviApprenantResponse> result = learnersPage.map(learnerId -> new SuiviApprenantResponse(
                learnerId, displayNames.resolveOrNull(learnerId), progression(formation,
                registrationsByLearner.getOrDefault(learnerId, List.of()), qcms, publishedScenarios,
                attemptsByLearner.getOrDefault(learnerId, List.of()),
                executionsByLearner.getOrDefault(learnerId, List.of()),
                certificationsByLearner.getOrDefault(learnerId, List.of()))));
        return TrainingPageResponse.from(result, Function.identity());
    }

    private ProgressionFormationResponse progression(Formation formation,
                                                       List<InscriptionSession> registrations,
                                                       List<Evaluation> qcms,
                                                       List<ScenarioSimulation> publishedScenarios,
                                                       List<TentativeEvaluation> attempts,
                                                       List<ExecutionSimulation> learnerExecutions,
                                                       List<Certification> learnerCertifications) {
        Map<UUID, List<TentativeEvaluation>> attemptsByEvaluation = group(attempts,
                attempt -> attempt.getEvaluation().getId());
        // Un QCM désactivé ne reste une étape que pour l'apprenant qui l'a déjà passé.
        List<Evaluation> applicableQcms = qcms.stream()
                .filter(qcm -> qcm.estActive() || attemptsByEvaluation.containsKey(qcm.getId())).toList();
        // La clé est stable entre révisions : republier un scénario conserve la progression acquise.
        Map<UUID, List<ExecutionSimulation>> executionsByScenario = group(learnerExecutions,
                execution -> execution.getScenario().getScenarioKey());
        Map<UUID, List<Certification>> certificationsByEvaluation = group(learnerCertifications,
                certification -> certification.getEvaluation().getId());
        LocalDate todayUtc = LocalDate.now(clock.withZone(ZoneOffset.UTC));

        List<EtapeProgressionResponse> steps = new ArrayList<>();
        List<ConditionCertificationProgressionResponse> certificateConditions = new ArrayList<>();
        for (int index = 0; index < applicableQcms.size(); index++) {
            Evaluation evaluation = applicableQcms.get(index);
            List<TentativeEvaluation> evaluationAttempts = attemptsByEvaluation.getOrDefault(evaluation.getId(), List.of());
            steps.add(evaluationStep(evaluation, index + 1, evaluationAttempts));
            certificateConditions.add(certificationCondition(evaluation, index + 1, evaluationAttempts,
                    certificationsByEvaluation.getOrDefault(evaluation.getId(), List.of()), todayUtc));
        }
        for (int index = 0; index < publishedScenarios.size(); index++) {
            ScenarioSimulation scenario = publishedScenarios.get(index);
            steps.add(simulationStep(scenario, index + 1,
                    executionsByScenario.getOrDefault(scenario.getScenarioKey(), List.of())));
        }

        steps.sort(Comparator.comparing((EtapeProgressionResponse step) -> step.type().ordinal())
                .thenComparingInt(EtapeProgressionResponse::numero));
        int completed = (int) steps.stream().filter(step -> step.statut() == StatutEtapeProgression.TERMINEE).count();
        int applicable = steps.size();
        BigDecimal percent = applicable == 0 ? null : BigDecimal.valueOf(completed * 100L)
                .divide(BigDecimal.valueOf(applicable), 2, RoundingMode.HALF_UP);

        List<InscriptionProgressionResponse> registrationRows = registrations.stream()
                .sorted(Comparator.comparing(row -> row.getSession().getDateDebut()))
                .map(row -> new InscriptionProgressionResponse(row.getSession().getId(),
                        row.getSession().getDateDebut(), row.getInscritLe(), row.getSession().getAnnuleeLe()))
                .toList();
        return new ProgressionFormationResponse(formation.getId(), formation.getTitre(), formation.getPrerequis(),
                registrationRows, completed, applicable, percent, List.copyOf(steps),
                List.copyOf(certificateConditions));
    }

    private static EtapeProgressionResponse evaluationStep(Evaluation evaluation, int number,
                                                             List<TentativeEvaluation> attempts) {
        TentativeEvaluation latest = attempts.isEmpty() ? null : attempts.getFirst();
        BigDecimal bestScore = attempts.stream().map(TentativeEvaluation::getScoreSur100)
                .max(Comparator.naturalOrder()).orElse(null);
        boolean passed = attempts.stream().anyMatch(TentativeEvaluation::isReussie);
        return new EtapeProgressionResponse(evaluation.getId(), TypeEtapeProgression.EVALUATION, number,
                "QCM " + number, attempts.isEmpty() ? StatutEtapeProgression.A_FAIRE : StatutEtapeProgression.TERMINEE,
                attempts.size(), bestScore, latest == null ? null : latest.getScoreSur100(),
                attempts.isEmpty() ? null : passed, latest == null ? null : latest.getSoumiseLe(), null);
    }

    private static EtapeProgressionResponse simulationStep(ScenarioSimulation scenario, int number,
                                                            List<ExecutionSimulation> attempts) {
        List<ExecutionSimulation> completed = attempts.stream()
                .filter(execution -> execution.getStatut() == StatutExecutionSimulation.TERMINEE).toList();
        ExecutionSimulation latestCompleted = completed.isEmpty() ? null : completed.getFirst();
        ExecutionSimulation latestInProgress = attempts.stream()
                .filter(execution -> execution.getStatut() == StatutExecutionSimulation.EN_COURS)
                .findFirst().orElse(null);
        BigDecimal bestScore = completed.stream().map(ExecutionSimulation::getScoreSur100)
                .filter(score -> score != null).max(Comparator.naturalOrder()).orElse(null);
        StatutEtapeProgression status = !completed.isEmpty() ? StatutEtapeProgression.TERMINEE
                : latestInProgress != null ? StatutEtapeProgression.EN_COURS : StatutEtapeProgression.A_FAIRE;
        Instant latestActivity = attempts.stream().map(ExecutionSimulation::getCommenceeLe)
                .filter(date -> date != null).max(Comparator.naturalOrder()).orElse(null);
        return new EtapeProgressionResponse(scenario.getId(), TypeEtapeProgression.SIMULATION, number,
                scenario.getTitre(), status, attempts.size(), bestScore,
                latestCompleted == null ? null : latestCompleted.getScoreSur100(), null, latestActivity,
                latestInProgress == null ? null : latestInProgress.getId());
    }

    private static ConditionCertificationProgressionResponse certificationCondition(Evaluation evaluation, int number,
                                                                                       List<TentativeEvaluation> attempts,
                                                                                       List<Certification> certificates,
                                                                                       LocalDate todayUtc) {
        Certification valid = certificates.stream().filter(certificate -> certificate.estValideAu(todayUtc))
                .max(Comparator.comparing(Certification::getValideJusquAu)).orElse(null);
        if (valid != null) {
            return new ConditionCertificationProgressionResponse(evaluation.getId(), number,
                    StatutConditionCertification.VALIDE, valid.getId(), valid.getValideJusquAu());
        }
        Certification expired = certificates.stream().filter(certificate -> certificate.getRevoqueeLe() == null)
                .max(Comparator.comparing(Certification::getValideJusquAu))
                .orElse(null);
        if (expired != null) {
            return new ConditionCertificationProgressionResponse(evaluation.getId(), number,
                    StatutConditionCertification.EXPIREE, expired.getId(), expired.getValideJusquAu());
        }
        boolean passed = attempts.stream().anyMatch(TentativeEvaluation::isReussie);
        return new ConditionCertificationProgressionResponse(evaluation.getId(), number,
                passed ? StatutConditionCertification.A_DELIVRER : StatutConditionCertification.REUSSITE_QCM_REQUISE,
                null, null);
    }

    private static <T, K> Map<K, List<T>> group(Collection<T> rows, Function<T, K> key) {
        return rows.stream().collect(Collectors.groupingBy(key));
    }

    private static PageRequest pageRequest(int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new BadRequestException("PAGINATION_INVALIDE",
                    "page doit être positif et size doit être compris entre 1 et 100.");
        }
        return PageRequest.of(page, size, Sort.unsorted());
    }

    private static void requireFormationOwnerOrAdmin(Formation formation, CurrentUser user) {
        if (user.has(Role.ADMIN)) return;
        if (!user.has(Role.FORMATEUR) || !formation.getCreePar().equals(user.keycloakId())) {
            throw new AccessDeniedException("Le formateur ne possède pas cette formation.");
        }
    }

    private static CurrentUser currentUser() {
        return CurrentUser.current().orElseThrow(() -> new AccessDeniedException("Authentification requise"));
    }
}
