package tn.esprit.rescueops.training.web;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tn.esprit.rescueops.training.dto.SimulationExecutionHistoriqueResponse;
import tn.esprit.rescueops.training.dto.SimulationExecutionProgressResponse;
import tn.esprit.rescueops.training.dto.SimulationPageResponse;
import tn.esprit.rescueops.training.dto.SimulationReponseRequest;
import tn.esprit.rescueops.training.dto.SimulationScenarioApprenantResponse;
import tn.esprit.rescueops.training.dto.SimulationScenarioGestionResponse;
import tn.esprit.rescueops.training.dto.SimulationScenarioRequest;
import tn.esprit.rescueops.training.dto.SimulationScenarioResumeResponse;
import tn.esprit.rescueops.training.service.SimulationService;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/trainings")
@Validated
@Tag(name = "Simulations BF-18", description = "Scénarios versionnés, parcours conditionnels et résultats calculés par le serveur.")
public class SimulationController {

    private final SimulationService service;

    public SimulationController(SimulationService service) {
        this.service = service;
    }

    @PostMapping("/formations/{formationId}/simulations")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Créer un brouillon de scénario",
            description = "Le créateur est dérivé du token. Un brouillon peut rester incomplet jusqu'à sa publication. Chaque action peut poursuivre vers la situation suivante, cibler une situation par son ordre dans la révision ou terminer le parcours. Les champs de transition absents conservent le parcours linéaire historique.")
    @ApiResponses({@ApiResponse(responseCode = "201", description = "Brouillon créé"),
            @ApiResponse(responseCode = "400", description = "Corps invalide"),
            @ApiResponse(responseCode = "403", description = "Formation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Formation absente")})
    public SimulationScenarioGestionResponse creer(@PathVariable UUID formationId,
                                                   @Valid @RequestBody SimulationScenarioRequest request) {
        return service.creerBrouillon(formationId, request);
    }

    @PutMapping("/simulations/{scenarioKey}/brouillon")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Enregistrer un brouillon ou créer la prochaine révision brouillon",
            description = "Une révision publiée est immuable. Une sauvegarde après publication crée une nouvelle révision. Chaque action peut poursuivre vers la situation suivante, cibler une situation de la même révision ou terminer le parcours. Les champs de transition absents conservent le parcours linéaire historique.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Brouillon enregistré"),
            @ApiResponse(responseCode = "400", description = "Corps invalide"),
            @ApiResponse(responseCode = "403", description = "Formation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Scénario absent"),
            @ApiResponse(responseCode = "409", description = "Création simultanée d'un brouillon")})
    public SimulationScenarioGestionResponse enregistrer(@PathVariable UUID scenarioKey,
                                                          @Valid @RequestBody SimulationScenarioRequest request) {
        return service.enregistrerBrouillon(scenarioKey, request);
    }

    @PostMapping("/simulations/{scenarioKey}/publier")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Publier le brouillon d'un scénario",
            description = "Valide au moins une situation et deux actions par situation, les destinations, l'accessibilité de toutes les situations, l'absence de cycle et la terminaison de chaque parcours; l'ancienne révision active est archivée transactionnellement.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Révision publiée"),
            @ApiResponse(responseCode = "403", description = "Formation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Brouillon absent"),
            @ApiResponse(responseCode = "409", description = "Conflit de publication"),
            @ApiResponse(responseCode = "422", description = "Scénario incomplet")})
    public SimulationScenarioGestionResponse publier(@PathVariable UUID scenarioKey) {
        return service.publier(scenarioKey);
    }

    @GetMapping("/formations/{formationId}/simulations")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN')")
    @Operation(summary = "Lister les scénarios d'une formation",
            description = "L'apprenant ne voit que les révisions publiées; le formateur propriétaire et ADMIN voient les révisions de gestion.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Scénarios listés"),
            @ApiResponse(responseCode = "403", description = "Formation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Formation absente")})
    public List<SimulationScenarioResumeResponse> lister(@PathVariable UUID formationId) {
        return service.listerPourFormation(formationId);
    }

    @GetMapping("/simulations/{scenarioRevisionId}")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter une révision de scénario",
            description = "ADMIN et le FORMATEUR propriétaire reçoivent le DTO de gestion. L'APPRENANT, y compris un principal FORMATEUR non propriétaire, reçoit le DTO sans points, corrigé ni feedback.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Révision trouvée", content = @Content(
            schema = @Schema(oneOf = {SimulationScenarioApprenantResponse.class, SimulationScenarioGestionResponse.class}))),
            @ApiResponse(responseCode = "403", description = "Accès refusé"),
            @ApiResponse(responseCode = "404", description = "Révision visible absente")})
    public Object detail(@PathVariable UUID scenarioRevisionId) {
        return service.detailPourUtilisateur(scenarioRevisionId);
    }

    @PostMapping("/simulations/{scenarioRevisionId}/executions")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Démarrer une tentative de simulation",
            description = "Vérifie les publications et l'inscription, puis retourne uniquement la première situation et les libellés d'actions.")
    @ApiResponses({@ApiResponse(responseCode = "201", description = "Exécution démarrée"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant"),
            @ApiResponse(responseCode = "404", description = "Scénario absent"),
            @ApiResponse(responseCode = "422", description = "Scénario/formation non publiés ou inscription absente")})
    public SimulationExecutionProgressResponse demarrer(@PathVariable UUID scenarioRevisionId) {
        return service.demarrer(scenarioRevisionId);
    }

    @PostMapping("/simulations/executions/{executionId}/reponses")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Soumettre une action pour l'étape courante",
            description = "Le serveur vérifie l'étape et l'action, enregistre une seule réponse, choisit la transition configurée et calcule le score sur les situations parcourues. Les doublons renvoient 409.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Réponse enregistrée"),
            @ApiResponse(responseCode = "400", description = "Corps invalide"),
            @ApiResponse(responseCode = "403", description = "Exécution appartenant à un autre apprenant"),
            @ApiResponse(responseCode = "404", description = "Exécution absente"),
            @ApiResponse(responseCode = "409", description = "Réponse double ou exécution terminée"),
            @ApiResponse(responseCode = "422", description = "Étape ou action incompatible")})
    public SimulationExecutionProgressResponse repondre(@PathVariable UUID executionId,
                                                         @Valid @RequestBody SimulationReponseRequest request) {
        return service.repondre(executionId, request);
    }

    @GetMapping("/simulations/executions/{executionId}")
    @PreAuthorize("hasAnyRole('APPRENANT', 'FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter une exécution et ses réponses enregistrées",
            description = "Un apprenant ne peut consulter que ses exécutions; un formateur doit posséder la formation.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Exécution trouvée"),
            @ApiResponse(responseCode = "403", description = "Exécution hors du périmètre de l'utilisateur"),
            @ApiResponse(responseCode = "404", description = "Exécution absente")})
    public SimulationExecutionHistoriqueResponse detailExecution(@PathVariable UUID executionId) {
        return service.detailExecution(executionId);
    }

    @GetMapping("/simulations/executions/{executionId}/reprise")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Relire la révision d'origine d'une tentative en cours",
            description = "Seul l'apprenant propriétaire peut reprendre cette tentative, même si sa révision est archivée. Les situations déjà parcourues sont projetées dans l'ordre des réponses, suivies de l'étape courante; aucun barème ni corrigé n'est renvoyé.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Révision de la tentative"),
            @ApiResponse(responseCode = "403", description = "Rôle insuffisant ou tentative d'un autre apprenant"),
            @ApiResponse(responseCode = "404", description = "Exécution ou révision indisponible"),
            @ApiResponse(responseCode = "409", description = "Exécution terminée")})
    public SimulationScenarioApprenantResponse scenarioDeReprise(@PathVariable UUID executionId) {
        return service.scenarioDeReprise(executionId);
    }

    @GetMapping("/me/simulations")
    @PreAuthorize("hasRole('APPRENANT')")
    @Operation(summary = "Consulter l'historique personnel des simulations",
            description = "Identité déterminée depuis le token. Tri stable par commencement décroissant puis identifiant décroissant; taille maximale 100.")
    public SimulationPageResponse<SimulationExecutionHistoriqueResponse> historiquePersonnel(
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.historiqueApprenant(page, size);
    }

    @GetMapping("/formations/{formationId}/simulations/executions")
    @PreAuthorize("hasAnyRole('FORMATEUR', 'ADMIN')")
    @Operation(summary = "Consulter les résultats de simulation d'une formation",
            description = "FORMATEUR est limité aux formations dont creePar correspond à son sujet Keycloak. Taille de page maximale : 100.")
    @ApiResponses({@ApiResponse(responseCode = "200", description = "Résultats listés"),
            @ApiResponse(responseCode = "403", description = "Formation hors du périmètre du formateur"),
            @ApiResponse(responseCode = "404", description = "Formation absente")})
    public SimulationPageResponse<SimulationExecutionHistoriqueResponse> historiqueFormation(
            @PathVariable UUID formationId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return service.historiqueFormation(formationId, page, size);
    }
}
