package tn.esprit.rescueops.training.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record EvaluationCreateRequest(
        @NotNull @Min(0) @Max(100) Integer scoreMinimal,
        @NotEmpty List<@NotNull @Valid EvaluationQuestionRequest> questions) {
}
