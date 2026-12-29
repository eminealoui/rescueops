package tn.esprit.rescueops.training.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.CertificationResponse;
import tn.esprit.rescueops.training.dto.EvaluationResultatResponse;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.dto.InscriptionHistoriqueResponse;
import tn.esprit.rescueops.training.dto.TentativeEvaluationHistoriqueResponse;
import tn.esprit.rescueops.training.dto.TrainingPageResponse;
import tn.esprit.rescueops.training.service.ConsultationFormationService;

import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
@Validated
@Tag(name = "Historiques et gestion ms-training", description = "Consultations paginées et filtrées par le sujet Keycloak.")
public class ConsultationFormationController {

    private final ConsultationFormationService service;

    public ConsultationFormationController(ConsultationFormationService service) {
        this.service = service;
    }

    @GetMapping("/formations/gestion")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Lister les formations gérées par l'utilisateur")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Formations paginées"),
            @ApiResponse(responseCode = "400", description = "Pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant")})
    public TrainingPageResponse<FormationResponse> formationsGestion(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.formationsGestion(page, size);
    }

    @GetMapping("/me/inscriptions")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Consulter ses inscriptions aux sessions")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Inscriptions personnelles paginées"),
            @ApiResponse(responseCode = "400", description = "Pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant")})
    public TrainingPageResponse<InscriptionHistoriqueResponse> inscriptionsPersonnelles(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.inscriptionsPersonnelles(page, size);
    }

    @GetMapping("/me/evaluations")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Consulter son historique de tentatives QCM")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Tentatives personnelles paginées"),
            @ApiResponse(responseCode = "400", description = "Pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant")})
    public TrainingPageResponse<TentativeEvaluationHistoriqueResponse> evaluationsPersonnelles(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.evaluationsPersonnelles(page, size);
    }

    @GetMapping("/evaluations/{evaluationId}/resultats")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Lister les tentatives et les apprenants ayant réussi une évaluation")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Résultats paginés"),
            @ApiResponse(responseCode = "400", description = "Pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Évaluation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Évaluation absente")})
    public TrainingPageResponse<EvaluationResultatResponse> resultatsEvaluation(
            @PathVariable UUID evaluationId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.resultatsEvaluation(evaluationId, page, size);
    }

    @GetMapping("/me/certifications")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Consulter ses certifications valides et expirées")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Certifications personnelles paginées"),
            @ApiResponse(responseCode = "400", description = "Pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant")})
    public TrainingPageResponse<CertificationResponse> certificationsPersonnelles(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.certificationsPersonnelles(page, size);
    }

    @GetMapping("/formations/{formationId}/certifications")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter les certifications d'une formation")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Certifications paginées, valides et expirées"),
            @ApiResponse(responseCode = "400", description = "Pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Formation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Formation absente")})
    public TrainingPageResponse<CertificationResponse> certificationsFormation(
            @PathVariable UUID formationId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.certificationsFormation(formationId, page, size);
    }
}
