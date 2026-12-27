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

/** BF-04 : parc des ambulances. */
@RestController
@RequestMapping("/api/resources/ambulances")
@PreAuthorize(Droits.LECTURE)
public class AmbulanceController {

    private final AmbulanceService service;

    public AmbulanceController(AmbulanceService service) {
        this.service = service;
    }

    @GetMapping
    public List<AmbulanceResponse> lister(@RequestParam(required = false) Disponibilite statut,
                                          @RequestParam(required = false) TypeAmbulance type) {
        return service.lister(statut, type);
    }

    @GetMapping("/{id}")
    public AmbulanceResponse trouver(@PathVariable UUID id) {
        return service.trouver(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Droits.GESTION)
    public AmbulanceResponse creer(@Valid @RequestBody AmbulanceRequest request) {
        return service.creer(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(Droits.GESTION)
    public AmbulanceResponse modifier(@PathVariable UUID id, @Valid @RequestBody AmbulanceRequest request) {
        return service.modifier(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Droits.GESTION)
    public void retirer(@PathVariable UUID id) {
        service.retirer(id);
    }

    @PutMapping("/{id}/equipe")
    @PreAuthorize(Droits.GESTION)
    public AmbulanceResponse affecterEquipe(@PathVariable UUID id, @RequestBody AffecterEquipeRequest request) {
        return service.affecterEquipe(id, request.equipeId());
    }
}
