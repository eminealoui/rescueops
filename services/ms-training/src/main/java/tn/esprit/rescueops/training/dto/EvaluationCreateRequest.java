package tn.esprit.rescueops.training.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import java.util.List;

/** {@code tentativesMax} absent : nombre de tentatives illimité. */
public record EvaluationCreateRequest(
        @NotNull @Min(1) @Max(100) Integer scoreMinimal,
        @NotEmpty List<@NotNull @Valid EvaluationQuestionRequest> questions,
        @Min(1) @Max(100) Integer tentativesMax) {

    public EvaluationCreateRequest(Integer scoreMinimal, List<EvaluationQuestionRequest> questions) {
        this(scoreMinimal, questions, null);
    }
}
