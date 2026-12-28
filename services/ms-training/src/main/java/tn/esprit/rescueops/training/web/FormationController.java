package tn.esprit.rescueops.training.web;

import org.springframework.web.bind.annotation.PutMapping;
import tn.esprit.rescueops.training.dto.FormationRequest;
import tn.esprit.rescueops.training.dto.FormationResponse;
import tn.esprit.rescueops.training.service.FormationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/trainings/formations")
public class FormationController {

    private final FormationService service;

    public FormationController(FormationService service) {
        this.service = service;
    }

    @GetMapping
    public List<FormationResponse> listerPubliees() {
        return service.listerPubliees();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public FormationResponse creer(@Valid @RequestBody FormationRequest request) {
        return service.creer(request);
    }

    @GetMapping("/{id}")
    public FormationResponse trouver(@PathVariable UUID id) {
        return service.trouver(id);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public FormationResponse modifier(@PathVariable UUID id, @Valid @RequestBody FormationRequest request) {
        return service.modifier(id, request);
    }

    @PostMapping("/{id}/archiver")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public FormationResponse archiver(@PathVariable UUID id) {
        return service.archiver(id);
    }

    @PostMapping("/{id}/publier")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    public FormationResponse publier(@PathVariable UUID id) {
        return service.publier(id);
    }
}
