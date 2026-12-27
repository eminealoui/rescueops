package tn.esprit.rescueops.dispatch.web;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import tn.esprit.rescueops.dispatch.dto.AffectationModification;
import tn.esprit.rescueops.dispatch.dto.AffectationResponse;
import tn.esprit.rescueops.dispatch.dto.RecommandationResponse;
import tn.esprit.rescueops.dispatch.dto.StatistiquesDispatch;
import tn.esprit.rescueops.dispatch.service.AdminDispatchService;

import java.util.List;

/** Back-office du dispatching (Module 3). Toutes les routes exigent le rôle ADMIN. */
@RestController
@RequestMapping("/api/dispatch/admin")
@PreAuthorize("hasRole('ADMIN')")
public class AdminDispatchController {

    private final AdminDispatchService service;

    public AdminDispatchController(AdminDispatchService service) {
        this.service = service;
    }

    @GetMapping("/statistiques")
    public StatistiquesDispatch statistiques() {
        return service.statistiques();
    }

    @PutMapping("/affectations/{id}")
    public AffectationResponse modifier(@PathVariable Long id, @Valid @RequestBody AffectationModification demande) {
        return service.modifier(id, demande);
    }

    @DeleteMapping("/affectations/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable Long id) {
        service.supprimer(id);
    }

    @GetMapping("/recommandations")
    public List<RecommandationResponse> listerRecommandations() {
        return service.listerRecommandations();
    }

    @DeleteMapping("/recommandations/{incidentId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void purger(@PathVariable String incidentId) {
        service.purgerRecommandations(incidentId);
    }
}
