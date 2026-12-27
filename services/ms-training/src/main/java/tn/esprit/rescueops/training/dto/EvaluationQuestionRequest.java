package tn.esprit.rescueops.training.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record EvaluationQuestionRequest(
        @NotBlank @Size(max = 1000) String enonce,
        @NotEmpty @Size(min = 2) List<@Valid EvaluationOptionRequest> options) {

    @AssertTrue(message = "Chaque question doit avoir exactement une bonne réponse")
    public boolean isUneBonneReponse() {
        return options == null || options.stream().filter(option -> Boolean.TRUE.equals(option.correcte())).count() == 1;
    }
}
