package tn.esprit.rescueops.training.service;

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
        evaluation.setScoreMinimal(request.scoreMinimal());
        evaluation.setCreePar(CurrentUser.current().orElseThrow().keycloakId());
        evaluation.setCreeLe(Instant.now(clock));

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

        return toResponse(evaluations.save(evaluation));
    }

    @Transactional(readOnly = true)
    public List<EvaluationResponse> listerPourFormation(UUID formationId) {
        var formation = formations.findById(formationId)
                .orElseThrow(() -> new NotFoundException("Formation introuvable"));
        AccesFormation.masquerBrouillon(formation);
        return evaluations.findByFormation_IdOrderByCreeLeAsc(formationId).stream()
                .map(EvaluationService::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public EvaluationResponse trouver(UUID evaluationId) {
        Evaluation evaluation = evaluations.findById(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        AccesFormation.masquerBrouillon(evaluation.getFormation());
        return toResponse(evaluation);
    }

    @Transactional
    public EvaluationAttemptResponse passer(UUID evaluationId, EvaluationAnswerRequest request) {
        String apprenantId = CurrentUser.current().orElseThrow().keycloakId();
        Evaluation evaluation = evaluations.findById(evaluationId)
                .orElseThrow(() -> new NotFoundException("Évaluation introuvable"));
        UUID formationId = evaluation.getFormation().getId();
        AccesFormation.exigerFormationPublieePourApprenant(evaluation.getFormation());
        if (!inscriptions.existsBySession_Formation_IdAndApprenantUserId(formationId, apprenantId)) {
            throw new BusinessRuleException("INSCRIPTION_REQUISE",
                    "L'apprenant doit être inscrit à une session de cette formation pour passer l'évaluation.");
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

    private static EvaluationResponse toResponse(Evaluation evaluation) {
        List<EvaluationQuestionResponse> questions = evaluation.getQuestions().stream()
                .map(question -> new EvaluationQuestionResponse(question.getId(), question.getEnonce(),
                        question.getOrdre(), question.getOptions().stream()
                        .map(option -> new EvaluationOptionResponse(option.getId(), option.getTexte(), option.getOrdre()))
                        .toList()))
                .toList();
        return new EvaluationResponse(evaluation.getId(), evaluation.getFormation().getId(),
                evaluation.getScoreMinimal(), evaluation.getCreeLe(), questions);
    }
}
