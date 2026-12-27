package tn.esprit.rescueops.training.web;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.CertificationCreateRequest;
import tn.esprit.rescueops.training.dto.CertificationResponse;
import tn.esprit.rescueops.training.service.CertificationService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/trainings/certifications")
public class CertificationController {

    private final CertificationService service;

    public CertificationController(CertificationService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Délivrer une certification après une évaluation réussie")
    public CertificationResponse delivrer(@Valid @RequestBody CertificationCreateRequest request) {
        return service.delivrer(request);
    }

    @GetMapping("/valides")
    @PreAuthorize("hasAnyRole('GESTIONNAIRE_RESSOURCES', 'ADMIN')")
    @Operation(summary = "Lister les certifications valides d'un titulaire",
            description = "Contrat MS2/MS6. Un appel technique sans jeton utilisateur officiel n'est pas configuré dans RescueOps.")
    public List<CertificationResponse> valides(@RequestParam UUID userId) {
        return service.certificationsValides(userId);
    }
}
