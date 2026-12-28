package tn.esprit.rescueops.training.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CertificationRevocationRequest(@NotBlank @Size(max = 500) String motif) {
}
