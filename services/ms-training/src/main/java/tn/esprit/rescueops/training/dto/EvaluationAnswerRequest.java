package tn.esprit.rescueops.training.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.UUID;

public record EvaluationAnswerRequest(@NotEmpty List<@NotNull @Valid SelectedAnswerRequest> reponses) {

    public record SelectedAnswerRequest(@NotNull UUID questionId, @NotNull UUID optionId) {
    }
}
