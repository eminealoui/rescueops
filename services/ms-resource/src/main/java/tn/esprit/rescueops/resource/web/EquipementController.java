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

/** BF-04 : équipements médicaux. */
@RestController
@RequestMapping("/api/resources/equipements")
@PreAuthorize(Droits.LECTURE)
public class EquipementController {

    private final EquipementService service;

    public EquipementController(EquipementService service) {
        this.service = service;
    }

    @GetMapping
    public List<EquipementResponse> lister() {
        return service.lister();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(Droits.GESTION)
    public EquipementResponse creer(@Valid @RequestBody EquipementRequest request) {
        return service.creer(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(Droits.GESTION)
    public EquipementResponse modifier(@PathVariable UUID id, @Valid @RequestBody EquipementRequest request) {
        return service.modifier(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize(Droits.GESTION)
    public void supprimer(@PathVariable UUID id) {
        service.supprimer(id);
    }
}
