package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.training.domain.Evaluation;
import tn.esprit.rescueops.training.domain.EvaluationOption;
import tn.esprit.rescueops.training.domain.EvaluationQuestion;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.StatutFormation;
import tn.esprit.rescueops.training.domain.TentativeEvaluation;
import tn.esprit.rescueops.training.dto.EvaluationAnswerRequest;
import tn.esprit.rescueops.training.repository.EvaluationRepository;
import tn.esprit.rescueops.training.repository.FormationRepository;
import tn.esprit.rescueops.training.repository.InscriptionSessionRepository;
import tn.esprit.rescueops.training.repository.TentativeEvaluationRepository;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class EvaluationServiceTest {

    private final FormationRepository formations = mock(FormationRepository.class);
    private final EvaluationRepository evaluations = mock(EvaluationRepository.class);
    private final InscriptionSessionRepository inscriptions = mock(InscriptionSessionRepository.class);
    private final TentativeEvaluationRepository tentatives = mock(TentativeEvaluationRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-01T10:00:00Z"), ZoneOffset.UTC);
    private final EvaluationService service = new EvaluationService(formations, evaluations, inscriptions,
            tentatives, clock);

    @AfterEach
    void nettoyerSecurite() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void scoreSurCentEtSeuilInclusifSontCalculesCoteServeur() {
        UUID apprenantId = UUID.randomUUID();
        Evaluation evaluation = evaluation(50);
        authentifier(apprenantId.toString());
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(
                evaluation.getFormation().getId(), apprenantId.toString())).thenReturn(true);
        when(tentatives.save(any(TentativeEvaluation.class))).thenAnswer(invocation -> {
            TentativeEvaluation saved = invocation.getArgument(0);
            saved.setId(UUID.randomUUID());
            return saved;
        });

        var result = service.passer(evaluation.getId(), reponses(evaluation,
                evaluation.getQuestions().get(0).getOptions().get(0).getId(),
                evaluation.getQuestions().get(1).getOptions().get(1).getId()));

        assertThat(result.scoreSur100()).isEqualByComparingTo(new BigDecimal("50.00"));
        assertThat(result.reussie()).isTrue();
        assertThat(result.soumiseLe()).isEqualTo(Instant.parse("2026-12-01T10:00:00Z"));
    }

    @Test
    void scoreSousLeSeuilEstConserveCommeEchec() {
        UUID apprenantId = UUID.randomUUID();
        Evaluation evaluation = evaluation(51);
        authentifier(apprenantId.toString());
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(
                evaluation.getFormation().getId(), apprenantId.toString())).thenReturn(true);
        when(tentatives.save(any(TentativeEvaluation.class))).thenAnswer(invocation -> invocation.getArgument(0));

        var result = service.passer(evaluation.getId(), reponses(evaluation,
                evaluation.getQuestions().get(0).getOptions().get(1).getId(),
                evaluation.getQuestions().get(1).getOptions().get(1).getId()));

        assertThat(result.scoreSur100()).isEqualByComparingTo(new BigDecimal("0.00"));
        assertThat(result.reussie()).isFalse();
    }

    @Test
    void inscriptionEstRequiseAvantLePassage() {
        UUID apprenantId = UUID.randomUUID();
        Evaluation evaluation = evaluation(50);
        authentifier(apprenantId.toString());
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(
                evaluation.getFormation().getId(), apprenantId.toString())).thenReturn(false);

        assertThatThrownBy(() -> service.passer(evaluation.getId(), reponses(evaluation,
                evaluation.getQuestions().get(0).getOptions().get(0).getId(),
                evaluation.getQuestions().get(1).getOptions().get(0).getId())))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("INSCRIPTION_REQUISE");
    }

    @Test
    void toutesLesQuestionsDoiventRecevoirUneReponse() {
        UUID apprenantId = UUID.randomUUID();
        Evaluation evaluation = evaluation(50);
        authentifier(apprenantId.toString());
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(
                evaluation.getFormation().getId(), apprenantId.toString())).thenReturn(true);

        var incomplete = new EvaluationAnswerRequest(List.of(new EvaluationAnswerRequest.SelectedAnswerRequest(
                evaluation.getQuestions().get(0).getId(), evaluation.getQuestions().get(0).getOptions().get(0).getId())));

        assertThatThrownBy(() -> service.passer(evaluation.getId(), incomplete))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("REPONSES_INCOMPLETES");
    }

    @Test
    void unePropositionDuneAutreQuestionEstRefusee() {
        UUID apprenantId = UUID.randomUUID();
        Evaluation evaluation = evaluation(50);
        authentifier(apprenantId.toString());
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));
        when(inscriptions.existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(
                evaluation.getFormation().getId(), apprenantId.toString())).thenReturn(true);

        var answers = reponses(evaluation,
                evaluation.getQuestions().get(0).getOptions().get(0).getId(),
                evaluation.getQuestions().get(1).getOptions().get(0).getId());
        answers = new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.getQuestions().get(0).getId(),
                        evaluation.getQuestions().get(1).getOptions().get(0).getId()),
                answers.reponses().get(1)));
        EvaluationAnswerRequest invalidAnswers = answers;

        assertThatThrownBy(() -> service.passer(evaluation.getId(), invalidAnswers))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("REPONSE_INVALIDE");
    }

    @Test
    void passageAuQcmDuneFormationNonPublieeRenvoieFormationNonPubliee() {
        UUID apprenantId = UUID.randomUUID();
        Evaluation evaluation = evaluation(50);
        evaluation.getFormation().setStatut(StatutFormation.BROUILLON);
        authentifier(apprenantId.toString());
        when(evaluations.findByIdForUpdate(evaluation.getId())).thenReturn(Optional.of(evaluation));

        assertThatThrownBy(() -> service.passer(evaluation.getId(), reponses(evaluation,
                evaluation.getQuestions().get(0).getOptions().get(0).getId(),
                evaluation.getQuestions().get(1).getOptions().get(0).getId())))
                .isInstanceOf(BusinessRuleException.class)
                .extracting("code").isEqualTo("FORMATION_NON_PUBLIEE");
    }

    private static EvaluationAnswerRequest reponses(Evaluation evaluation, UUID option1, UUID option2) {
        return new EvaluationAnswerRequest(List.of(
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.getQuestions().get(0).getId(), option1),
                new EvaluationAnswerRequest.SelectedAnswerRequest(evaluation.getQuestions().get(1).getId(), option2)));
    }

    private static Evaluation evaluation(int scoreMinimal) {
        Formation formation = new Formation();
        formation.setId(UUID.randomUUID());
        formation.setStatut(StatutFormation.PUBLIEE);
        Evaluation evaluation = new Evaluation();
        evaluation.setId(UUID.randomUUID());
        evaluation.setFormation(formation);
        evaluation.setScoreMinimal(scoreMinimal);
        evaluation.setCreeLe(Instant.parse("2026-12-01T09:00:00Z"));
        for (int index = 0; index < 2; index++) {
            EvaluationQuestion question = new EvaluationQuestion();
            question.setId(UUID.randomUUID());
            question.setEvaluation(evaluation);
            question.setEnonce("Question " + index);
            question.setOrdre(index + 1);
            EvaluationOption correct = new EvaluationOption();
            correct.setId(UUID.randomUUID());
            correct.setQuestion(question);
            correct.setCorrecte(true);
            EvaluationOption incorrect = new EvaluationOption();
            incorrect.setId(UUID.randomUUID());
            incorrect.setQuestion(question);
            incorrect.setCorrecte(false);
            question.setOptions(List.of(correct, incorrect));
            evaluation.getQuestions().add(question);
        }
        return evaluation;
    }

    private static void authentifier(String subject) {
        Instant now = Instant.now();
        Jwt jwt = Jwt.withTokenValue("test-token").header("alg", "none").subject(subject)
                .claim("realm_access", java.util.Map.of("roles", List.of("APPRENANT")))
                .issuedAt(now).expiresAt(now.plusSeconds(60)).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
    }
}
