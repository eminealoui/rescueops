package tn.esprit.rescueops.resource.web;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.bind.annotation.*;
import tn.esprit.rescueops.resource.domain.*;
import tn.esprit.rescueops.resource.dto.*;
import tn.esprit.rescueops.resource.service.*;

import java.util.List;
import java.util.UUID;

/** BF-04 et BF-05 : équipes de secours et planning de garde. */
@RestController
@RequestMapping("/api/resources/equipes")
@PreAuthorize(Droits.LECTURE)
public class EquipeController {

    private final EquipeService service;

    public EquipeController(EquipeService service) {
        this.service = service;
    }

    @GetMapping
    public List<EquipeResponse> lister() {
        return service.lister();
    }

    @GetMapping("/{id}")
    public EquipeResponse trouver(@PathVariable UUID id) {
        return service.trouver(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Droits.GESTION)
    public EquipeResponse creer(@Valid @RequestBody EquipeRequest request) {
        return service.creer(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(Droits.GESTION)
    public EquipeResponse modifier(@PathVariable UUID id, @Valid @RequestBody EquipeRequest request) {
        return service.modifier(id, request);
    }

    @PatchMapping("/{id}/statut")
    @PreAuthorize(Droits.GESTION)
    public EquipeResponse changerStatut(@PathVariable UUID id, @Valid @RequestBody StatutEquipeRequest request) {
        return service.changerStatut(id, request.statut());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Droits.GESTION)
    public void dissoudre(@PathVariable UUID id) {
        service.dissoudre(id);
    }

    @GetMapping("/{id}/creneaux")
    public List<CreneauResponse> planning(@PathVariable UUID id) {
        return service.planning(id);
    }

    @PostMapping("/{id}/creneaux")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Droits.GESTION)
    public CreneauResponse ajouterCreneau(@PathVariable UUID id, @Valid @RequestBody CreneauRequest request) {
        return service.ajouterCreneau(id, request);
    }

    @DeleteMapping("/creneaux/{creneauId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Droits.GESTION)
    public void supprimerCreneau(@PathVariable UUID creneauId) {
        service.supprimerCreneau(creneauId);
    }
}
