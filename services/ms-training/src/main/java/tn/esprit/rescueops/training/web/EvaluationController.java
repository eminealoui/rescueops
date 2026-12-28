package tn.esprit.rescueops.training.web;

import tn.esprit.rescueops.training.dto.EvaluationGestionResponse;
import org.springframework.web.bind.annotation.PutMapping;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.EvaluationAnswerRequest;
import tn.esprit.rescueops.training.dto.EvaluationAttemptResponse;
import tn.esprit.rescueops.training.dto.EvaluationCreateRequest;
import tn.esprit.rescueops.training.dto.EvaluationResponse;
import tn.esprit.rescueops.training.service.EvaluationService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
public class EvaluationController {

    private final EvaluationService service;

    public EvaluationController(EvaluationService service) {
        this.service = service;
    }

    @PostMapping("/formations/{formationId}/evaluations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Créer un QCM pour une formation",
            description = "Chaque question doit avoir au moins deux propositions et une seule bonne réponse.")
    public EvaluationResponse creer(@PathVariable UUID formationId,
                                    @Valid @RequestBody EvaluationCreateRequest request) {
        return service.creer(formationId, request);
    }

    @GetMapping("/formations/{formationId}/evaluations")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN')")
    @Operation(summary = "Lister les évaluations d'une formation",
            description = "Les DTO ne révèlent jamais les bonnes réponses.")
    public List<EvaluationResponse> lister(@PathVariable UUID formationId) {
        return service.listerPourFormation(formationId);
    }

    @GetMapping("/evaluations/{evaluationId}")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter un QCM sans son corrigé")
    public EvaluationResponse trouver(@PathVariable UUID evaluationId) {
        return service.trouver(evaluationId);
    }

    @GetMapping("/evaluations/{evaluationId}/gestion")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter un QCM avec son corrigé", description = "Réservé au propriétaire et à l'administrateur.")
    public EvaluationGestionResponse consulterPourGestion(@PathVariable UUID evaluationId) {
        return service.consulterPourGestion(evaluationId);
    }

    @PutMapping("/evaluations/{evaluationId}")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Modifier un QCM jamais passé")
    public EvaluationGestionResponse modifier(@PathVariable UUID evaluationId,
                                              @Valid @RequestBody EvaluationCreateRequest request) {
        return service.modifier(evaluationId, request);
    }

    @PostMapping("/evaluations/{evaluationId}/desactiver")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Retirer un QCM aux apprenants en conservant ses résultats")
    public EvaluationGestionResponse desactiver(@PathVariable UUID evaluationId) {
        return service.changerActivation(evaluationId, false);
    }

    @PostMapping("/evaluations/{evaluationId}/activer")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Proposer de nouveau un QCM désactivé")
    public EvaluationGestionResponse activer(@PathVariable UUID evaluationId) {
        return service.changerActivation(evaluationId, true);
    }

    @PostMapping("/evaluations/{evaluationId}/passer")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Passer un QCM",
            description = "Le client transmet uniquement une proposition par question; le serveur calcule le score sur 100.")
    public EvaluationAttemptResponse passer(@PathVariable UUID evaluationId,
                                            @Valid @RequestBody EvaluationAnswerRequest request) {
        return service.passer(evaluationId, request);
    }
}
