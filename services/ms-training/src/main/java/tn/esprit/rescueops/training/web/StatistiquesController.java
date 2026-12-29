package tn.esprit.rescueops.training.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.StatistiquesResponse;
import tn.esprit.rescueops.training.service.StatistiquesService;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
@Validated
@Tag(name = "Statistiques ms-training", description = "Tableau de bord agrégé des formations autorisées.")
public class StatistiquesController {

    private final StatistiquesService service;

    public StatistiquesController(StatistiquesService service) {
        this.service = service;
    }

    @GetMapping("/statistiques")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter le tableau de bord statistique",
            description = "Période civile UTC inclusive (30 jours par défaut, 366 au maximum). Série journalière "
                    + "jusqu'à 31 jours, hebdomadaire au-delà. FORMATEUR : ses formations; ADMIN : toutes.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Indicateurs, séries et détail paginé"),
            @ApiResponse(responseCode = "400", description = "Période, filtre ou pagination invalide"),
            @ApiResponse(responseCode = "401", description = "Jeton absent ou invalide"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant"),
            @ApiResponse(responseCode = "404", description = "Formation absente ou hors du périmètre")})
    public StatistiquesResponse statistiques(
            @Parameter(description = "Première date incluse (AAAA-MM-JJ, UTC)")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate du,
            @Parameter(description = "Dernière date incluse (AAAA-MM-JJ, UTC)")
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate au,
            @RequestParam(required = false) UUID formationId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.calculer(du, au, formationId, page, size);
    }
}
