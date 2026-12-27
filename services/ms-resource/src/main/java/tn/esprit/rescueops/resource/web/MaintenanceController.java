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

/** BF-04 : maintenances des ambulances. */
@RestController
@RequestMapping("/api/resources/maintenances")
@PreAuthorize(Droits.GESTION)
public class MaintenanceController {

    private final MaintenanceService service;

    public MaintenanceController(MaintenanceService service) {
        this.service = service;
    }

    @GetMapping
    public List<MaintenanceResponse> lister(@RequestParam(required = false) StatutMaintenance statut,
                                            @RequestParam(required = false) UUID ambulanceId) {
        return service.lister(statut, ambulanceId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public MaintenanceResponse planifier(@Valid @RequestBody MaintenanceRequest request, JwtAuthenticationToken auth) {
        return service.planifier(request, auth.getToken().getSubject());
    }

    @PostMapping("/{id}/demarrer")
    public MaintenanceResponse demarrer(@PathVariable UUID id) {
        return service.demarrer(id);
    }

    @PostMapping("/{id}/terminer")
    public MaintenanceResponse terminer(@PathVariable UUID id) {
        return service.terminer(id);
    }

    @PostMapping("/{id}/annuler")
    public MaintenanceResponse annuler(@PathVariable UUID id) {
        return service.annuler(id);
    }
}
