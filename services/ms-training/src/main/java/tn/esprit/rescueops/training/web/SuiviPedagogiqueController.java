package tn.esprit.rescueops.training.web;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.ProgressionFormationResponse;
import tn.esprit.rescueops.training.dto.SuiviApprenantResponse;
import tn.esprit.rescueops.training.dto.TrainingPageResponse;
import tn.esprit.rescueops.training.service.SuiviPedagogiqueService;

import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
@Validated
public class SuiviPedagogiqueController {

    private final SuiviPedagogiqueService service;

    public SuiviPedagogiqueController(SuiviPedagogiqueService service) {
        this.service = service;
    }

    @GetMapping("/me/progression")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Consulter sa progression pédagogique et ses conditions de certification")
    public TrainingPageResponse<ProgressionFormationResponse> progressionPersonnelle(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.progressionPersonnelle(page, size);
    }

    @GetMapping("/formations/{formationId}/progression")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Suivre la progression des apprenants inscrits à une formation")
    public TrainingPageResponse<SuiviApprenantResponse> progressionFormation(
            @PathVariable UUID formationId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.progressionFormation(formationId, page, size);
    }
}
