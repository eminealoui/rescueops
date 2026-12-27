package tn.esprit.rescueops.emergency.web;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.emergency.dto.SuiviIncidentResponse;
import tn.esprit.rescueops.emergency.service.SuiviIncidentService;

import java.util.UUID;

@RestController
@RequestMapping("/api/emergencies")
public class SuiviIncidentController {

    private final SuiviIncidentService service;

    public SuiviIncidentController(SuiviIncidentService service) {
        this.service = service;
    }

    @GetMapping("/{id}/suivi")
    @PreAuthorize("hasAnyRole('OPERATEUR', 'ADMIN')")
    public SuiviIncidentResponse suivre(@PathVariable UUID id) {
        return service.suivre(id);
    }
}
