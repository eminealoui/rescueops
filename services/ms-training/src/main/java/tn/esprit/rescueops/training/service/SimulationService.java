package tn.esprit.rescueops.training.service;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.domain.ActionSimulation;
import tn.esprit.rescueops.training.domain.ExecutionSimulation;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.ReponseSimulation;
import tn.esprit.rescueops.training.domain.ScenarioSimulation;
import tn.esprit.rescueops.training.domain.SituationSimulation;
import tn.esprit.rescueops.training.domain.StatutExecutionSimulation;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;
import tn.esprit.rescueops.training.dto.SimulationActionApprenantResponse;
import tn.esprit.rescueops.training.dto.SimulationActionGestionResponse;
import tn.esprit.rescueops.training.dto.SimulationExecutionHistoriqueResponse;
import tn.esprit.rescueops.training.dto.SimulationExecutionProgressResponse;
import tn.esprit.rescueops.training.dto.SimulationPageResponse;
import tn.esprit.rescueops.training.dto.SimulationReponseHistoriqueResponse;
import tn.esprit.rescueops.training.dto.SimulationReponseRequest;
import tn.esprit.rescueops.training.dto.SimulationScenarioApprenantResponse;
import tn.esprit.rescueops.training.dto.SimulationScenarioGestionResponse;
import tn.esprit.rescueops.training.dto.SimulationScenarioRequest;
import tn.esprit.rescueops.training.dto.SimulationScenarioResumeResponse;
import tn.esprit.rescueops.training.dto.SimulationSituationApprenantResponse;
import tn.esprit.rescueops.training.dto.SimulationSituationGestionResponse;
import tn.esprit.rescueops.training.dto.SimulationSituationRequest;
import tn.esprit.rescueops.training.repository.ActionSimulationRepository;
import tn.esprit.rescueops.training.repository.ExecutionSimulationRepository;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.ReponseSimulationRepository;
import tn.esprit.rescueops.training.repository.ScenarioSimulationRepository;
import tn.esprit.rescueops.training.repository.SituationSimulationRepository;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
public class SimulationService {

    private static final int MAX_PAGE_SIZE = 100;

    private final FormationRepository formations;
    private final ScenarioSimulationRepository scenarios;
    private final SituationSimulationRepository situations;
    private final ActionSimulationRepository actions;
    private final ExecutionSimulationRepository executions;
    private final ReponseSimulationRepository reponses;
    private final InscriptionSessionRepository inscriptions;
    private final Clock clock;

    public SimulationService(FormationRepository formations, ScenarioSimulationRepository scenarios,
                             SituationSimulationRepository situations, ActionSimulationRepository actions,
                             ExecutionSimulationRepository executions, ReponseSimulationRepository reponses,
                             InscriptionSessionRepository inscriptions, Clock clock) {
        this.formations = formations;
        this.scenarios = scenarios;
        this.situations = situations;
        this.actions = actions;
        this.executions = executions;
        this.reponses = reponses;
        this.inscriptions = inscriptions;
        this.clock = clock;
    }

    @Transactional
    public SimulationScenarioGestionResponse creerBrouillon(UUID formationId, SimulationScenarioRequest request) {
        CurrentUser user = currentUser();
        Formation formation = formation(formationId);
        requireFormationOwnerOrAdmin(formation, user);

        ScenarioSimulation scenario = new ScenarioSimulation();
        scenario.setScenarioKey(UUID.randomUUID());
        scenario.setFormation(formation);
        scenario.setRevision(1);
        scenario.setStatut(StatutScenarioSimulation.BROUILLON);
        scenario.setCreePar(user.keycloakId());
        scenario.setCreeLe(clock.instant());
        scenario.setTitre(request.titre().trim());
        scenario.setDescription(clean(request.description()));
        scenario.setNiveau(request.niveau());
        replaceSituations(scenario, request.situations());
        return toManagement(scenarios.saveAndFlush(scenario));
    }

    /** Modifie le brouillon existant, ou ouvre la révision suivante si la dernière est publiée/archivée. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SimulationScenarioGestionResponse enregistrerBrouillon(UUID scenarioKey,
                                                                   SimulationScenarioRequest request) {
        try {
            CurrentUser user = currentUser();
            UUID formationId = scenarios.findFormationIdsByScenarioKeyOrderByRevisionDesc(scenarioKey).stream()
                    .findFirst().orElseThrow(() -> new NotFoundException("Scénario introuvable"));
            Formation lockedFormation = formations.findByIdForUpdate(formationId)
                    .orElseThrow(() -> new NotFoundException("Formation introuvable"));
            requireFormationOwnerOrAdmin(lockedFormation, user);

            List<ScenarioSimulation> lockedRevisions = scenarios.findByScenarioKeyForUpdate(scenarioKey);
            if (lockedRevisions.isEmpty()) {
                throw new NotFoundException("Scénario introuvable");
            }
            ScenarioSimulation latest = lockedRevisions.getFirst();
            ScenarioSimulation draft = lockedRevisions.stream()
                    .filter(s -> s.getStatut() == StatutScenarioSimulation.BROUILLON)
                    .findFirst().orElse(null);
            if (draft == null) {
                draft = new ScenarioSimulation();
                draft.setScenarioKey(scenarioKey);
                draft.setFormation(lockedFormation);
                draft.setRevision(latest.getRevision() + 1);
                draft.setStatut(StatutScenarioSimulation.BROUILLON);
                draft.setCreePar(user.keycloakId());
                draft.setCreeLe(clock.instant());
                draft.setTitre(request.titre().trim());
                draft.setDescription(clean(request.description()));
                draft.setNiveau(request.niveau());
                replaceSituations(draft, request.situations());
                try {
                    return toManagement(scenarios.saveAndFlush(draft));
                } catch (DataIntegrityViolationException duplicateDraft) {
                    throw new ConflictException("BROUILLON_CONCURRENT", "Une autre révision brouillon vient d'être créée.");
                }
            }

            draft.setTitre(request.titre().trim());
            draft.setDescription(clean(request.description()));
            draft.setNiveau(request.niveau());
            draft.getSituations().clear();
            scenarios.saveAndFlush(draft); // Supprime le contenu brouillon avant de réutiliser ses ordres.
            replaceSituations(draft, request.situations());
            return toManagement(scenarios.saveAndFlush(draft));
        } catch (PessimisticLockingFailureException | OptimisticLockingFailureException conflict) {
            throw new ConflictException("BROUILLON_CONCURRENT", "Une modification concurrente du scénario doit être rechargée.");
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SimulationScenarioGestionResponse publier(UUID scenarioKey) {
        try {
            CurrentUser user = currentUser();
            UUID formationId = scenarios.findFormationIdsByScenarioKeyOrderByRevisionDesc(scenarioKey).stream()
                    .findFirst().orElseThrow(() -> new NotFoundException("Scénario introuvable"));
            Formation lockedFormation = formations.findByIdForUpdate(formationId)
                    .orElseThrow(() -> new NotFoundException("Formation introuvable"));
            requireFormationOwnerOrAdmin(lockedFormation, user);
            List<ScenarioSimulation> lockedRevisions = scenarios.findByScenarioKeyForUpdate(scenarioKey);
            ScenarioSimulation draft = lockedRevisions.stream()
                    .filter(s -> s.getStatut() == StatutScenarioSimulation.BROUILLON)
                    .findFirst().orElse(null);
            if (draft == null) {
                if (lockedRevisions.stream().anyMatch(s -> s.getStatut() == StatutScenarioSimulation.PUBLIEE)) {
                    throw new ConflictException("SCENARIO_DEJA_PUBLIE", "Aucun brouillon n'est disponible pour cette publication.");
                }
                throw new NotFoundException("Brouillon de scénario introuvable");
            }
            validatePublishable(draft);

            ScenarioSimulation active = lockedRevisions.stream()
                    .filter(s -> s.getStatut() == StatutScenarioSimulation.PUBLIEE)
                    .findFirst().orElse(null);
            if (active != null) {
                active.setStatut(StatutScenarioSimulation.ARCHIVEE);
                scenarios.saveAndFlush(active);
            }
            draft.setStatut(StatutScenarioSimulation.PUBLIEE);
            draft.setPublieLe(clock.instant());
            try {
                return toManagement(scenarios.saveAndFlush(draft));
            } catch (DataIntegrityViolationException conflict) {
                throw new ConflictException("PUBLICATION_CONCURRENTE", "La révision a été modifiée par une publication concurrente.");
            }
        } catch (PessimisticLockingFailureException | OptimisticLockingFailureException conflict) {
            throw new ConflictException("PUBLICATION_CONCURRENTE", "Une publication concurrente du scénario doit être rechargée.");
        }
    }

    @Transactional(readOnly = true)
    public List<SimulationScenarioResumeResponse> listerPourFormation(UUID formationId) {
        Formation formation = formation(formationId);
        CurrentUser user = currentUser();
        List<ScenarioSimulation> rows;
        if (AccesFormation.adminOuProprietaire(formation, user)) {
            rows = scenarios.findByFormation_IdOrderByScenarioKeyAscRevisionDesc(formationId);
        } else if (user.has(Role.APPRENANT)) {
            rows = formation.getStatut() == StatutFormation.PUBLIEE
                    ? scenarios.findByFormation_IdAndStatutOrderByTitreAsc(formationId, StatutScenarioSimulation.PUBLIEE)
                    : List.of();
        } else {
            throw new AccessDeniedException("Accès refusé");
        }
        return rows.stream().map(this::toSummary).toList();
    }

    /** Choisit le DTO selon la propriété réelle de la formation et les rôles du principal. */
    @Transactional(readOnly = true)
    public Object detailPourUtilisateur(UUID scenarioRevisionId) {
        CurrentUser user = currentUser();
        ScenarioSimulation scenario = scenario(scenarioRevisionId);
        if (AccesFormation.adminOuProprietaire(scenario.getFormation(), user)) {
            return toManagement(scenario);
        }
        if (user.has(Role.APPRENANT)) {
            return detailApprenant(scenarioRevisionId);
        }
        throw new AccessDeniedException("AccÃ¨s refusÃ©");
    }

    @Transactional(readOnly = true)
    public SimulationScenarioGestionResponse detailGestion(UUID scenarioRevisionId) {
        CurrentUser user = currentUser();
        ScenarioSimulation scenario = scenario(scenarioRevisionId);
        requireFormationOwnerOrAdmin(scenario.getFormation(), user);
        return toManagement(scenario);
    }

    @Transactional(readOnly = true)
    public SimulationScenarioApprenantResponse detailApprenant(UUID scenarioRevisionId) {
        ScenarioSimulation scenario = scenario(scenarioRevisionId);
        if (scenario.getStatut() != StatutScenarioSimulation.PUBLIEE
                || scenario.getFormation().getStatut() != StatutFormation.PUBLIEE) {
            throw new NotFoundException("Scénario publié introuvable");
        }
        return toLearnerScenario(scenario);
    }

    @Transactional
    public SimulationExecutionProgressResponse demarrer(UUID scenarioRevisionId) {
        CurrentUser user = currentUser();
        ScenarioSimulation scenario = scenario(scenarioRevisionId);
        if (scenario.getStatut() != StatutScenarioSimulation.PUBLIEE
                || scenario.getFormation().getStatut() != StatutFormation.PUBLIEE) {
            throw new BusinessRuleException("SCENARIO_NON_PUBLIE", "Seul un scénario publié d'une formation publiée peut être démarré.");
        }
        if (!inscriptions.existsBySession_Formation_IdAndApprenantUserId(
                scenario.getFormation().getId(), user.keycloakId())) {
            throw new BusinessRuleException("INSCRIPTION_REQUISE", "L'apprenant doit être inscrit à une session de cette formation.");
        }
        List<SituationSimulation> steps = situations.findByScenario_IdOrderByOrdreAsc(scenarioRevisionId);
        if (steps.isEmpty()) {
            throw new BusinessRuleException("SCENARIO_INCOMPLET", "Le scénario ne contient aucune situation.");
        }
        ExecutionSimulation execution = new ExecutionSimulation();
        execution.setScenario(scenario);
        execution.setApprenantUserId(user.keycloakId());
        execution.setStatut(StatutExecutionSimulation.EN_COURS);
        execution.setCommenceeLe(clock.instant());
        ExecutionSimulation saved = executions.saveAndFlush(execution);
        return progress(saved, toLearnerSituation(steps.getFirst()), null, null);
    }

    @Transactional
    public SimulationExecutionProgressResponse repondre(UUID executionId, SimulationReponseRequest request) {
        try {
            return enregistrerReponse(executionId, request);
        } catch (PessimisticLockingFailureException | OptimisticLockingFailureException conflict) {
            throw new ConflictException("REPONSE_CONCURRENTE", "Une réponse concurrente est déjà en cours pour cette exécution.");
        }
    }

    private SimulationExecutionProgressResponse enregistrerReponse(UUID executionId, SimulationReponseRequest request) {
        CurrentUser user = currentUser();
        ExecutionSimulation execution = executions.findByIdForUpdate(executionId)
                .orElseThrow(() -> new NotFoundException("Exécution introuvable"));
        if (!execution.getApprenantUserId().equals(user.keycloakId())) {
            throw new AccessDeniedException("Cette exécution appartient à un autre apprenant.");
        }
        List<ReponseSimulation> alreadyAnswered = reponses.findByExecution_IdOrderByOrdreAsc(executionId);
        if (alreadyAnswered.stream().anyMatch(r -> r.getSituation().getId().equals(request.situationId()))) {
            throw new ConflictException("REPONSE_DEJA_SOUMISE", "Une réponse a déjà été enregistrée pour cette situation.");
        }
        if (execution.getStatut() != StatutExecutionSimulation.EN_COURS) {
            throw new ConflictException("EXECUTION_TERMINEE", "Cette exécution est terminée et ne peut plus être modifiée.");
        }

        List<SituationSimulation> steps = situations.findByScenario_IdOrderByOrdreAsc(execution.getScenario().getId());
        int expectedIndex = alreadyAnswered.size();
        if (expectedIndex >= steps.size()) {
            throw new ConflictException("EXECUTION_TERMINEE", "Toutes les situations ont déjà reçu une réponse.");
        }
        SituationSimulation expected = steps.get(expectedIndex);
        if (!expected.getId().equals(request.situationId())) {
            throw new BusinessRuleException("ETAPE_INVALIDE", "La réponse doit correspondre à l'étape courante.");
        }
        ActionSimulation action = actions.findById(request.actionId())
                .orElseThrow(() -> new BusinessRuleException("ACTION_INVALIDE", "Cette action ne fait pas partie de l'étape courante."));
        if (!action.getSituation().getId().equals(expected.getId())) {
            throw new BusinessRuleException("ACTION_INVALIDE", "Cette action ne fait pas partie de l'étape courante.");
        }

        ReponseSimulation answer = new ReponseSimulation();
        answer.setExecution(execution);
        answer.setSituation(expected);
        answer.setAction(action);
        answer.setScenarioRevisionId(execution.getScenario().getId());
        answer.setOrdre(expected.getOrdre());
        answer.setPointsObtenus(action.getPoints());
        answer.setRepondueLe(clock.instant());
        try {
            reponses.saveAndFlush(answer);
        } catch (DataIntegrityViolationException duplicate) {
            throw new ConflictException("REPONSE_DEJA_SOUMISE", "Une réponse a déjà été enregistrée pour cette situation.");
        }

        boolean finished = expectedIndex + 1 == steps.size();
        SituationSimulation next = finished ? null : steps.get(expectedIndex + 1);
        if (finished) {
            long earned = action.getPoints() + alreadyAnswered.stream().mapToLong(ReponseSimulation::getPointsObtenus).sum();
            long maximum = steps.stream().mapToLong(SituationSimulation::getPointsMax).sum();
            execution.setScoreSur100(CalculateurScoreSimulation.calculer(earned, maximum));
            execution.setStatut(StatutExecutionSimulation.TERMINEE);
            execution.setTermineeLe(clock.instant());
            executions.saveAndFlush(execution);
        }
        return progress(execution, next == null ? null : toLearnerSituation(next), action.getPoints(), action.getFeedback());
    }

    @Transactional(readOnly = true)
    public SimulationExecutionHistoriqueResponse detailExecution(UUID executionId) {
        ExecutionSimulation execution = executions.findById(executionId)
                .orElseThrow(() -> new NotFoundException("Exécution introuvable"));
        requireExecutionAccess(execution, currentUser());
        return toHistory(execution);
    }

    /** Seule la tentative désigne la révision à reprendre, même après son archivage. */
    @Transactional(readOnly = true)
    public SimulationScenarioApprenantResponse scenarioDeReprise(UUID executionId) {
        CurrentUser user = currentUser();
        ExecutionSimulation execution = executions.findById(executionId)
                .orElseThrow(() -> new NotFoundException("Exécution introuvable"));
        if (!user.has(Role.APPRENANT) || !execution.getApprenantUserId().equals(user.keycloakId())) {
            throw new AccessDeniedException("Seul l'apprenant propriétaire peut reprendre cette exécution.");
        }
        if (execution.getStatut() != StatutExecutionSimulation.EN_COURS) {
            throw new ConflictException("EXECUTION_TERMINEE", "Cette exécution est terminée et ne peut plus être reprise.");
        }
        ScenarioSimulation revision = execution.getScenario();
        if ((revision.getStatut() != StatutScenarioSimulation.PUBLIEE
                && revision.getStatut() != StatutScenarioSimulation.ARCHIVEE)
                || revision.getFormation().getStatut() != StatutFormation.PUBLIEE) {
            throw new NotFoundException("Révision de reprise indisponible");
        }
        return toLearnerScenario(revision);
    }

    @Transactional(readOnly = true)
    public SimulationPageResponse<SimulationExecutionHistoriqueResponse> historiqueApprenant(int page, int size) {
        CurrentUser user = currentUser();
        Page<ExecutionSimulation> result = executions.findByApprenantUserIdOrderByCommenceeLeDescIdDesc(
                user.keycloakId(), pageRequest(page, size));
        return page(result);
    }

    @Transactional(readOnly = true)
    public SimulationPageResponse<SimulationExecutionHistoriqueResponse> historiqueFormation(UUID formationId,
                                                                                              int page, int size) {
        Formation formation = formation(formationId);
        requireFormationOwnerOrAdmin(formation, currentUser());
        return page(executions.findByScenario_Formation_IdOrderByCommenceeLeDescIdDesc(
                formationId, pageRequest(page, size)));
    }

    private SimulationPageResponse<SimulationExecutionHistoriqueResponse> page(Page<ExecutionSimulation> source) {
        return new SimulationPageResponse<>(source.getContent().stream().map(this::toHistory).toList(),
                source.getNumber(), source.getSize(), source.getTotalElements(), source.getTotalPages(),
                source.isFirst(), source.isLast());
    }

    private static PageRequest pageRequest(int page, int size) {
        if (page < 0 || size < 1 || size > MAX_PAGE_SIZE) {
            throw new IllegalArgumentException("Pagination invalide");
        }
        return PageRequest.of(page, size, Sort.by(Sort.Order.desc("commenceeLe"), Sort.Order.desc("id")));
    }

    private SimulationExecutionHistoriqueResponse toHistory(ExecutionSimulation execution) {
        ScenarioSimulation scenario = execution.getScenario();
        List<SimulationReponseHistoriqueResponse> answerRows = reponses
                .findByExecution_IdOrderByOrdreAsc(execution.getId()).stream()
                .map(answer -> new SimulationReponseHistoriqueResponse(answer.getSituation().getId(),
                        answer.getSituation().getTitre(), answer.getAction().getId(), answer.getAction().getLibelle(),
                        answer.getPointsObtenus(), answer.getAction().getFeedback(), answer.getRepondueLe()))
                .toList();
        return new SimulationExecutionHistoriqueResponse(execution.getId(), scenario.getId(), scenario.getScenarioKey(),
                scenario.getRevision(), scenario.getFormation().getId(), scenario.getTitre(), execution.getApprenantUserId(),
                execution.getStatut(), execution.getScoreSur100(), execution.getCommenceeLe(), execution.getTermineeLe(),
                answerRows);
    }

    private SimulationExecutionProgressResponse progress(ExecutionSimulation execution,
                                                           SimulationSituationApprenantResponse current,
                                                           Integer points, String feedback) {
        return new SimulationExecutionProgressResponse(execution.getId(), execution.getScenario().getId(),
                execution.getStatut(), current, points, feedback, execution.getScoreSur100(),
                execution.getCommenceeLe(), execution.getTermineeLe());
    }

    private SimulationScenarioGestionResponse toManagement(ScenarioSimulation scenario) {
        return new SimulationScenarioGestionResponse(scenario.getId(), scenario.getScenarioKey(),
                scenario.getFormation().getId(), scenario.getRevision(), scenario.getTitre(), scenario.getDescription(),
                scenario.getNiveau(), scenario.getStatut(), scenario.getCreePar(), scenario.getCreeLe(), scenario.getPublieLe(),
                scenario.getSituations().stream().map(step -> new SimulationSituationGestionResponse(step.getId(),
                        step.getOrdre(), step.getTitre(), step.getConsigne(), step.getPointsMax(),
                        step.getActions().stream().map(action -> new SimulationActionGestionResponse(action.getId(),
                                action.getOrdre(), action.getLibelle(), action.getFeedback(), action.getPoints())).toList()))
                        .toList());
    }

    private SimulationScenarioApprenantResponse toLearnerScenario(ScenarioSimulation scenario) {
        return new SimulationScenarioApprenantResponse(scenario.getId(), scenario.getScenarioKey(), scenario.getRevision(),
                scenario.getTitre(), scenario.getDescription(), scenario.getNiveau(),
                scenario.getSituations().stream().map(this::toLearnerSituation).toList());
    }

    private SimulationSituationApprenantResponse toLearnerSituation(SituationSimulation step) {
        return new SimulationSituationApprenantResponse(step.getId(), step.getOrdre(), step.getTitre(), step.getConsigne(),
                step.getActions().stream().map(action -> new SimulationActionApprenantResponse(
                        action.getId(), action.getOrdre(), action.getLibelle())).toList());
    }

    private SimulationScenarioResumeResponse toSummary(ScenarioSimulation scenario) {
        return new SimulationScenarioResumeResponse(scenario.getId(), scenario.getScenarioKey(),
                scenario.getFormation().getId(), scenario.getRevision(), scenario.getTitre(), scenario.getDescription(),
                scenario.getNiveau(), scenario.getStatut(), scenario.getPublieLe());
    }

    private void replaceSituations(ScenarioSimulation scenario, List<tn.esprit.rescueops.training.dto.SimulationSituationRequest> input) {
        if (input == null) {
            return;
        }
        List<SituationSimulation> mapped = new ArrayList<>();
        for (int i = 0; i < input.size(); i++) {
            var source = input.get(i);
            SituationSimulation step = new SituationSimulation();
            step.setScenario(scenario);
            step.setOrdre(i + 1);
            step.setTitre(source.titre().trim());
            step.setConsigne(source.consigne().trim());
            step.setPointsMax(source.pointsMax());
            List<ActionSimulation> choices = new ArrayList<>();
            if (source.actions() != null) {
                for (int j = 0; j < source.actions().size(); j++) {
                    var choiceSource = source.actions().get(j);
                    if (choiceSource.points() > source.pointsMax()) {
                        throw new BusinessRuleException("POINTS_ACTION_INCOHERENTS",
                                "Les points d'une action ne peuvent pas dépasser les points maximum de sa situation.");
                    }
                    ActionSimulation choice = new ActionSimulation();
                    choice.setSituation(step);
                    choice.setOrdre(j + 1);
                    choice.setLibelle(choiceSource.libelle().trim());
                    choice.setFeedback(choiceSource.feedback().trim());
                    choice.setPoints(choiceSource.points());
                    choices.add(choice);
                }
            }
            step.setActions(choices);
            mapped.add(step);
        }
        scenario.getSituations().addAll(mapped);
    }

    private static void validatePublishable(ScenarioSimulation scenario) {
        if (scenario.getSituations().isEmpty()) {
            throw new BusinessRuleException("SCENARIO_INCOMPLET", "Un scénario publié doit contenir au moins une situation.");
        }
        for (SituationSimulation step : scenario.getSituations()) {
            if (step.getActions().size() < 2) {
                throw new BusinessRuleException("ACTIONS_INSUFFISANTES", "Chaque situation doit contenir au moins deux actions.");
            }
            for (ActionSimulation action : step.getActions()) {
                if (action.getPoints() > step.getPointsMax()) {
                    throw new BusinessRuleException("POINTS_ACTION_INCOHERENTS",
                            "Les points d'une action ne peuvent pas dépasser les points maximum de sa situation.");
                }
            }
        }
    }

    private Formation formation(UUID id) {
        return formations.findById(id).orElseThrow(() -> new NotFoundException("Formation introuvable"));
    }

    private ScenarioSimulation scenario(UUID id) {
        return scenarios.findById(id).orElseThrow(() -> new NotFoundException("Scénario introuvable"));
    }

    private void requireExecutionAccess(ExecutionSimulation execution, CurrentUser user) {
        if (user.has(Role.ADMIN)) {
            return;
        }
        if (user.has(Role.APPRENANT)) {
            if (!execution.getApprenantUserId().equals(user.keycloakId())) {
                throw new AccessDeniedException("Cette exécution appartient à un autre apprenant.");
            }
            return;
        }
        if (user.has(Role.FORMATEUR)) {
            requireFormationOwnerOrAdmin(execution.getScenario().getFormation(), user);
            return;
        }
        throw new AccessDeniedException("Accès refusé");
    }

    private static void requireFormationOwnerOrAdmin(Formation formation, CurrentUser user) {
        if (user.has(Role.ADMIN)) {
            return;
        }
        if (!user.has(Role.FORMATEUR) || !formation.getCreePar().equals(user.keycloakId())) {
            throw new AccessDeniedException("Le formateur ne possède pas cette formation.");
        }
    }

    private static CurrentUser currentUser() {
        return CurrentUser.current().orElseThrow(() -> new AccessDeniedException("Authentification requise"));
    }

    private static String clean(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
