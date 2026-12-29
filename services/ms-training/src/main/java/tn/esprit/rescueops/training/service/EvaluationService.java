package tn.esprit.rescueops.training.service;

import tn.esprit.rescueops.common.error.ConflictException;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.dto.EvaluationOptionRequest;
import tn.esprit.rescueops.training.dto.EvaluationQuestionRequest;
import tn.esprit.rescueops.training.dto.EvaluationGestionResponse;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.training.domain.Evaluation;
import tn.esprit.rescueops.training.domain.EvaluationOption;
import tn.esprit.rescueops.training.domain.EvaluationQuestion;
import tn.esprit.rescueops.training.domain.ReponseTentative;
import tn.esprit.rescueops.training.domain.TentativeEvaluation;
import tn.esprit.rescueops.training.dto.EvaluationAnswerRequest;
import tn.esprit.rescueops.training.dto.EvaluationAttemptResponse;
import tn.esprit.rescueops.training.dto.EvaluationCreateRequest;
import tn.esprit.rescueops.training.dto.EvaluationOptionResponse;
import tn.esprit.rescueops.training.dto.EvaluationQuestionResponse;
import tn.esprit.rescueops.training.dto.EvaluationResponse;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class EvaluationService {

    private final FormationRepository formations;
    private final EvaluationRepository evaluations;
    private final InscriptionSessionRepository inscriptions;
    private final TentativeEvaluationRepository tentatives;
    private final Clock clock;

    public EvaluationService(FormationRepository formations, EvaluationRepository evaluations,
                             InscriptionSessionRepository inscriptions,
                             TentativeEvaluationRepository tentatives, Clock clock) {
        this.formations = formations;
        this.evaluations = evaluations;
        this.inscriptions = inscriptions;
        this.tentatives = tentatives;
        this.clock = clock;
    }

    @Transactional
    public EvaluationResponse creer(UUID formationId, EvaluationCreateRequest request) {
        var formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(formation);
        Evaluation evaluation = new Evaluation();
        evaluation.setFormation(formation);
        evaluation.setCreePar(CurrentUser.current().orElseThrow().keycloakId());
        evaluation.setCreeLe(Instant.now(clock));
        appliquer(evaluation, request);
        return toResponse(evaluations.save(evaluation), true, null);
    }

    /** Le corrigé d'un QCM déjà passé est figé : le désactiver puis en créer un autre conserve les résultats. */
    @Transactional
    public EvaluationGestionResponse modifier(UUID evaluationId, EvaluationCreateRequest request) {
        Evaluation evaluation = evaluationGeree(evaluationId);
        if (tentatives.countByEvaluation_Id(evaluationId) > 0) {
            throw new ConflictException("EVALUATION_DEJA_PASSEE",
                    "Ce QCM a déjà été passé. Désactivez-le et créez-en un nouveau.");
        }
        evaluation.getQuestions().clear();
        evaluations.flush(); // Libère les ordres uniques avant de réinsérer les questions.
        appliquer(evaluation, request);
        return toGestion(evaluations.save(evaluation), 0);
    }

    @Transactional(readOnly = true)
    public EvaluationGestionResponse consulterPourGestion(UUID evaluationId) {
        Evaluation evaluation = evaluations.findById(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(evaluation.getFormation());
        return toGestion(evaluation, tentatives.countByEvaluation_Id(evaluationId));
    }

    @Transactional
    public EvaluationGestionResponse changerActivation(UUID evaluationId, boolean active) {
        Evaluation evaluation = evaluationGeree(evaluationId);
        if (evaluation.estActive() != active) {
            evaluation.setDesactiveeLe(active ? null : Instant.now(clock));
        }
        return toGestion(evaluations.save(evaluation), tentatives.countByEvaluation_Id(evaluationId));
    }

    private Evaluation evaluationGeree(UUID evaluationId) {
        Evaluation evaluation = evaluations.findByIdForUpdate(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        AccesFormation.exigerProprietaireOuAdmin(evaluation.getFormation());
        return evaluation;
    }

    private static void appliquer(Evaluation evaluation, EvaluationCreateRequest request) {
        evaluation.setScoreMinimal(request.scoreMinimal());
        evaluation.setTentativesMax(request.tentativesMax());
        for (int questionIndex = 0; questionIndex < request.questions().size(); questionIndex++) {
            var questionRequest = request.questions().get(questionIndex);
            EvaluationQuestion question = new EvaluationQuestion();
            question.setEvaluation(evaluation);
            question.setEnonce(questionRequest.enonce().trim());
            question.setOrdre(questionIndex + 1);

            for (int optionIndex = 0; optionIndex < questionRequest.options().size(); optionIndex++) {
                var optionRequest = questionRequest.options().get(optionIndex);
                EvaluationOption option = new EvaluationOption();
                option.setQuestion(question);
                option.setTexte(optionRequest.texte().trim());
                option.setCorrecte(Boolean.TRUE.equals(optionRequest.correcte()));
                option.setOrdre(optionIndex + 1);
                question.getOptions().add(option);
            }
            evaluation.getQuestions().add(question);
        }
    }

    @Transactional(readOnly = true)
    public List<EvaluationResponse> listerPourFormation(UUID formationId) {
        var formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.masquerBrouillon(formation);
        return evaluations.findByFormation_IdOrderByCreeLeAsc(formationId).stream()
                .filter(evaluation -> evaluation.estActive() || estGestionnaire(evaluation))
                .map(this::toVisibleResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public EvaluationResponse trouver(UUID evaluationId) {
        Evaluation evaluation = evaluations.findById(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        AccesFormation.masquerBrouillon(evaluation.getFormation());
        if (!evaluation.estActive() && !estGestionnaire(evaluation)) {
            throw new NotFoundException("Évaluation introuvable");
        }
        return toVisibleResponse(evaluation);
    }

    /** Les questions ne sont montrées qu'aux gestionnaires et aux apprenants inscrits. */
    private EvaluationResponse toVisibleResponse(Evaluation evaluation) {
        if (estGestionnaire(evaluation)) {
            return toResponse(evaluation, true, null);
        }
        String userId = AccesFormation.utilisateurCourant().keycloakId();
        boolean inscrit = inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(
                evaluation.getFormation().getId(), userId);
        Integer restantes = !inscrit || evaluation.getTentativesMax() == null ? null
                : (int) Math.max(0, evaluation.getTentativesMax()
                        - tentatives.countByEvaluation_IdAndApprenantUserId(evaluation.getId(), userId));
        return toResponse(evaluation, inscrit, restantes);
    }

    private static boolean estGestionnaire(Evaluation evaluation) {
        CurrentUser user = AccesFormation.utilisateurCourant();
        return user.has(Role.ADMIN)
                || user.has(Role.FORMATEUR) && evaluation.getFormation().getCreePar().equals(user.keycloakId());
    }

    @Transactional
    public EvaluationAttemptResponse passer(UUID evaluationId, EvaluationAnswerRequest request) {
        String apprenantId = CurrentUser.current().orElseThrow().keycloakId();
        // Verrou : deux envois simultanés ne peuvent pas dépasser la limite, ni croiser une modification du QCM.
        Evaluation evaluation = evaluations.findByIdForUpdate(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        UUID formationId = evaluation.getFormation().getId();
        AccesFormation.exigerFormationPublieePourApprenant(evaluation.getFormation());
        if (!inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(formationId, apprenantId)) {
            throw new BusinessRuleException("INSCRIPTION_REQUISE",
                    "L'apprenant doit être inscrit à une session de cette formation pour passer l'évaluation.");
        }

        if (!evaluation.estActive()) {
            throw new BusinessRuleException("EVALUATION_DESACTIVEE", "Ce QCM n'est plus proposé.");
        }
        if (evaluation.getTentativesMax() != null && tentatives.countByEvaluation_IdAndApprenantUserId(
                evaluationId, apprenantId) >= evaluation.getTentativesMax()) {
            throw new BusinessRuleException("TENTATIVES_EPUISEES", "Vous avez utilisé toutes vos tentatives pour ce QCM.");
        }

        Map<UUID, EvaluationQuestion> questions = new HashMap<>();
        evaluation.getQuestions().forEach(question -> questions.put(question.getId(), question));
        if (request.reponses().size() != questions.size()) {
            throw new BusinessRuleException("REPONSES_INCOMPLETES",
                    "Une réponse est requise pour chacune des questions.");
        }

        Set<UUID> questionsRepondues = new HashSet<>();
        List<ReponseTentative> reponsesEnregistrees = new ArrayList<>();
        int bonnesReponses = 0;
        for (EvaluationAnswerRequest.SelectedAnswerRequest selection : request.reponses()) {
            EvaluationQuestion question = questions.get(selection.questionId());
            if (question == null || !questionsRepondues.add(question.getId())) {
                throw new BusinessRuleException("REPONSE_INVALIDE",
                        "Chaque question de l'évaluation doit recevoir une seule réponse.");
            }
            EvaluationOption option = question.getOptions().stream()
                    .filter(candidate -> candidate.getId().equals(selection.optionId()))
                    .findFirst()
                    .orElseThrow(() -> new BusinessRuleException("REPONSE_INVALIDE",
                            "La proposition choisie n'appartient pas à la question."));
            if (option.isCorrecte()) {
                bonnesReponses++;
            }
            ReponseTentative reponse = new ReponseTentative();
            reponse.setEvaluationId(evaluationId);
            reponse.setQuestion(question);
            reponse.setOption(option);
            reponsesEnregistrees.add(reponse);
        }

        BigDecimal score = BigDecimal.valueOf(bonnesReponses)
                .multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(questions.size()), 2, RoundingMode.HALF_UP);
        boolean reussie = score.compareTo(BigDecimal.valueOf(evaluation.getScoreMinimal())) >= 0;
        TentativeEvaluation tentative = new TentativeEvaluation();
        tentative.setEvaluation(evaluation);
        tentative.setApprenantUserId(apprenantId);
        tentative.setScoreSur100(score);
        tentative.setReussie(reussie);
        tentative.setSoumiseLe(Instant.now(clock));
        for (ReponseTentative reponse : reponsesEnregistrees) {
            reponse.setTentative(tentative);
            tentative.getReponses().add(reponse);
        }
        TentativeEvaluation saved = tentatives.save(tentative);
        return new EvaluationAttemptResponse(saved.getId(), evaluationId, saved.getScoreSur100(),
                saved.isReussie(), saved.getSoumiseLe());
    }

    private static EvaluationGestionResponse toGestion(Evaluation evaluation, long nombreTentatives) {
        return new EvaluationGestionResponse(evaluation.getId(), evaluation.getFormation().getId(),
                evaluation.getScoreMinimal(), evaluation.getTentativesMax(), evaluation.estActive(), nombreTentatives,
                evaluation.getQuestions().stream()
                        .map(question -> new EvaluationQuestionRequest(question.getEnonce(), question.getOptions().stream()
                                .map(option -> new EvaluationOptionRequest(option.getTexte(), option.isCorrecte()))
                                .toList()))
                        .toList());
    }

    private static EvaluationResponse toResponse(Evaluation evaluation, boolean avecQuestions, Integer restantes) {
        List<EvaluationQuestionResponse> questions = !avecQuestions ? List.of() : evaluation.getQuestions().stream()
                .map(question -> new EvaluationQuestionResponse(question.getId(), question.getEnonce(),
                        question.getOrdre(), question.getOptions().stream()
                        .map(option -> new EvaluationOptionResponse(option.getId(), option.getTexte(), option.getOrdre()))
                        .toList()))
                .toList();
        return new EvaluationResponse(evaluation.getId(), evaluation.getFormation().getId(),
                evaluation.getScoreMinimal(), evaluation.getCreeLe(), questions,
                evaluation.getTentativesMax(), restantes, evaluation.estActive());
    }
}
