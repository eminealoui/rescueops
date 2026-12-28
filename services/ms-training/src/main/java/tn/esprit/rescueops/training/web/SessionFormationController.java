package tn.esprit.rescueops.training.web;

import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PutMapping;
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
import tn.esprit.rescueops.training.dto.InscriptionSessionResponse;
import tn.esprit.rescueops.training.dto.SessionFormationRequest;
import tn.esprit.rescueops.training.dto.SessionFormationResponse;
import tn.esprit.rescueops.training.service.SessionFormationService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
public class SessionFormationController {

    private final SessionFormationService service;

    public SessionFormationController(SessionFormationService service) {
        this.service = service;
    }

    @PostMapping("/formations/{formationId}/sessions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public SessionFormationResponse creer(@PathVariable UUID formationId,
                                          @Valid @RequestBody SessionFormationRequest request) {
        return service.creer(formationId, request);
    }

    @GetMapping("/formations/{formationId}/sessions")
    public List<SessionFormationResponse> lister(@PathVariable UUID formationId) {
        return service.listerPourFormation(formationId);
    }

    @GetMapping("/sessions/{id}")
    public SessionFormationResponse trouver(@PathVariable UUID id) {
        return service.trouver(id);
    }

    @PutMapping("/sessions/{id}")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public SessionFormationResponse modifier(@PathVariable UUID id,
                                             @Valid @RequestBody SessionFormationRequest request) {
        return service.modifier(id, request);
    }

    @PostMapping("/sessions/{id}/annuler")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public SessionFormationResponse annuler(@PathVariable UUID id) {
        return service.annuler(id);
    }

    @DeleteMapping("/sessions/{id}/inscriptions/me")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('APPRENANT')")
    public void desinscrire(@PathVariable UUID id) {
        service.desinscrire(id);
    }

    @PostMapping("/sessions/{id}/inscriptions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('APPRENANT')")
    public InscriptionSessionResponse inscrire(@PathVariable UUID id) {
        return service.inscrire(id);
    }
}
